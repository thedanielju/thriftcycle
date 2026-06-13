from __future__ import annotations

# collections.defaultdict + deque implement a sliding-window rate limiter
# without pulling in a third-party rate-limit package.
from collections import defaultdict, deque
from contextlib import asynccontextmanager
# secrets.compare_digest is used instead of == for api key checks so timing
# side-channels do not leak key length or byte patterns.
import secrets
from time import monotonic
from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    FastAPI,
    File,
    Form,
    Header,
    HTTPException,
    Request,
    UploadFile,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from backend.config import BackendSettings
from backend.demo_data import DEMO_ASSET_DIR
from backend.repository import InMemoryThriftCycleRepository, ThriftCycleRepository
from backend.schemas import (
    CaptureImageRecord,
    CaptureSessionConnectRequest,
    CaptureSessionCreateRequest,
    CaptureSessionRecord,
    DashboardMetrics,
    DemoItem,
    GaylordCreateRequest,
    GaylordFullnessUpdateRequest,
    GaylordRecord,
    HealthResponse,
    IntakeClassifyRequest,
    IntakePredictionRecord,
    PriceChannelPredictRequest,
    PriceChannelPredictionRecord,
    ProcessedItemCreateRequest,
    ProcessedItemEcommerceHandoffUpdateRequest,
    ProcessedItemRecord,
    RulesEvaluateRequest,
    RulesResultRecord,
)
from backend.services import ThriftCycleService
from pymongo import AsyncMongoClient


# the classify endpoint is the most expensive call because it hits the vision
# model.  30 requests per 60 seconds keeps a single client from starving
# others during a live demo.
CLASSIFY_RATE_LIMIT_REQUESTS = 30
CLASSIFY_RATE_LIMIT_WINDOW_SECONDS = 60


async def verify_api_key(
    request: Request,
    x_api_key: Annotated[str | None, Header(alias="X-API-Key")] = None,
) -> None:
    expected_api_key = request.app.state.settings.backend_api_key
    # a missing key in config means the backend is not fully provisioned yet,
    # so we surface 503 instead of 401 to signal a setup problem rather than a
    # client auth problem.
    if not expected_api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Backend API key is not configured.",
        )
    if not x_api_key or not secrets.compare_digest(x_api_key, expected_api_key):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid API key.",
        )


def rate_limit_key(request: Request, expected_api_key: str) -> str:
    # prefer the x-forwarded-for header so rate limits work behind a reverse
    # proxy like nginx.  fall back to the direct client ip for local dev.
    forwarded_for = request.headers.get("X-Forwarded-For", "").split(",", 1)[0].strip()
    client_host = forwarded_for or (request.client.host if request.client else "unknown")
    # an authenticated api key gets its own bucket separate from anonymous ip
    # buckets.  this lets trusted integrations burst higher than the public
    # endpoint would allow from a shared ip.
    api_key = request.headers.get("X-API-Key")
    if (
        api_key
        and expected_api_key
        and secrets.compare_digest(api_key, expected_api_key)
    ):
        return f"api-key:configured:{client_host}"
    return f"ip:{client_host}"


def create_app(settings: BackendSettings | None = None) -> FastAPI:
    settings = settings or BackendSettings.from_env()
    # mutable dict holds per-key timestamp deques for the sliding window.
    # this lives in closure scope instead of app.state so the rate limiter
    # resets naturally when the app is recreated in tests.
    classify_rate_limit_events: dict[str, deque[float]] = defaultdict(deque)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        # the memory uri is a deliberate escape hatch for portfolio reviewers
        # who do not have mongodb atlas credentials.  all normal deployments
        # use the production mongo-backed repository.
        if settings.mongodb_uri == "memory://test":
            repository = InMemoryThriftCycleRepository(settings.mongodb_db_name)
            await repository.ensure_indexes()
            if settings.seed_demo_data:
                await repository.seed_demo_data()
            app.state.repository = repository
            app.state.service = ThriftCycleService(repository, settings)
            yield
            return

        client = AsyncMongoClient(
            settings.mongodb_uri,
            appname=settings.mongodb_app_name,
        )
        repository = ThriftCycleRepository(client, settings.mongodb_db_name)
        await repository.ensure_indexes()
        if settings.seed_demo_data:
            await repository.seed_demo_data()
        app.state.repository = repository
        app.state.service = ThriftCycleService(repository, settings)
        yield
        await client.close()

    app = FastAPI(
        title="ThriftCycle Backend",
        version="0.1.0",
        lifespan=lifespan,
    )
    app.state.settings = settings
    # cors is deliberately permissive for the demo origin set but turns off
    # credentials to avoid accidental cookie/session leakage across origins.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
        allow_headers=["Content-Type", "X-API-Key"],
    )
    # demo asset images are served as a static mount so the frontend can
    # display product photos without hitting the api for each one.
    app.mount(
        "/demo-assets",
        StaticFiles(directory=str(DEMO_ASSET_DIR), check_dir=False),
        name="demo-assets",
    )

    @app.middleware("http")
    async def limit_intake_classify(request: Request, call_next):
        # only the classify endpoint is rate-limited.  other endpoints are
        # cheap reads or gated behind api key auth already.
        if request.method == "POST" and request.url.path == "/intake/classify":
            key = rate_limit_key(request, settings.backend_api_key)
            now = monotonic()
            # monotonic clock is safe against system-time adjustments.
            window_start = now - CLASSIFY_RATE_LIMIT_WINDOW_SECONDS
            events = classify_rate_limit_events[key]
            # evict timestamps older than the window to bound memory.
            while events and events[0] <= window_start:
                events.popleft()
            if len(events) >= CLASSIFY_RATE_LIMIT_REQUESTS:
                # retry-after tells the client exactly when the window resets.
                retry_after = max(
                    1,
                    int(CLASSIFY_RATE_LIMIT_WINDOW_SECONDS - (now - events[0])),
                )
                return JSONResponse(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    content={"detail": "Rate limit exceeded."},
                    headers={"Retry-After": str(retry_after)},
                )
            events.append(now)
        return await call_next(request)

    # healthz is unauthenticated so load balancers can probe liveness.
    @app.get("/healthz", response_model=HealthResponse)
    async def healthz() -> HealthResponse:
        return HealthResponse(**(await app.state.service.health()))

    # captured images are served directly from disk so the frontend can render
    # previews without base64-encoding blobs through the json api.
    @app.get("/captured-images/{image_id}")
    async def get_captured_image(image_id: str) -> FileResponse:
        image = await app.state.service.get_capture_image_file(image_id)
        return FileResponse(
            image.file_path,
            media_type=image.content_type,
            # no-store prevents cdn or browser caching of live captures that may
            # change within a session.
            headers={"Cache-Control": "no-store"},
        )

    # all api routes below require a valid api key header.
    api_router = APIRouter(dependencies=[Depends(verify_api_key)])

    @api_router.get("/demo-items", response_model=list[DemoItem])
    async def get_demo_items() -> list[DemoItem]:
        return await app.state.service.get_demo_items()

    @api_router.post("/intake/classify", response_model=IntakePredictionRecord)
    async def classify_intake(
        payload: IntakeClassifyRequest,
    ) -> IntakePredictionRecord:
        return await app.state.service.classify_intake(payload)

    @api_router.post("/capture-sessions", response_model=CaptureSessionRecord)
    async def create_capture_session(
        request: Request,
        payload: CaptureSessionCreateRequest,
    ) -> CaptureSessionRecord:
        session = await app.state.service.create_capture_session(payload)
        # the connect url is built per-request because the host and scheme
        # depend on the reverse proxy headers of the current request.
        return session.model_copy(
            update={
                "connect_url": build_capture_connect_url(
                    request=request,
                    session_id=session.session_id,
                    session_token=session.session_token,
                )
            }
        )

    @api_router.get("/capture-sessions/{session_id}", response_model=CaptureSessionRecord)
    async def get_capture_session(
        request: Request,
        session_id: str,
    ) -> CaptureSessionRecord:
        session = await app.state.service.get_capture_session(session_id)
        return session.model_copy(
            update={
                "connect_url": build_capture_connect_url(
                    request=request,
                    session_id=session.session_id,
                    session_token=session.session_token,
                )
            }
        )

    @api_router.post(
        "/capture-sessions/{session_id}/connect",
        response_model=CaptureSessionRecord,
    )
    async def connect_capture_session(
        request: Request,
        session_id: str,
        payload: CaptureSessionConnectRequest,
    ) -> CaptureSessionRecord:
        session = await app.state.service.connect_capture_session(session_id, payload)
        return session.model_copy(
            update={
                "connect_url": build_capture_connect_url(
                    request=request,
                    session_id=session.session_id,
                    session_token=session.session_token,
                )
            }
        )

    @api_router.post(
        "/capture-sessions/{session_id}/images",
        response_model=CaptureImageRecord,
    )
    async def upload_capture_image(
        session_id: str,
        # form fields instead of json because the image is a multipart upload.
        session_token: Annotated[str, Form()],
        mode: Annotated[str, Form()],
        source: Annotated[str, Form()],
        width: Annotated[int | None, Form()] = None,
        height: Annotated[int | None, Form()] = None,
        image: UploadFile = File(...),
    ) -> CaptureImageRecord:
        return await app.state.service.upload_capture_image(
            session_id=session_id,
            session_token=session_token,
            mode=mode,
            source=source,
            width=width,
            height=height,
            upload=image,
        )

    @api_router.post(
        "/price-channel/predict",
        response_model=PriceChannelPredictionRecord,
    )
    async def predict_price_channel(
        payload: PriceChannelPredictRequest,
    ) -> PriceChannelPredictionRecord:
        return await app.state.service.predict_price_channel(payload)

    @api_router.post("/rules/evaluate", response_model=RulesResultRecord)
    async def evaluate_rules(payload: RulesEvaluateRequest) -> RulesResultRecord:
        return await app.state.service.evaluate_rules(payload)

    @api_router.post("/processed-items", response_model=ProcessedItemRecord)
    async def create_processed_item(
        payload: ProcessedItemCreateRequest,
    ) -> ProcessedItemRecord:
        return await app.state.service.create_processed_item(payload)

    @api_router.patch(
        "/processed-items/{item_id}/ecommerce-handoff",
        response_model=ProcessedItemRecord,
    )
    async def update_processed_item_ecommerce_handoff(
        item_id: str,
        payload: ProcessedItemEcommerceHandoffUpdateRequest,
    ) -> ProcessedItemRecord:
        return await app.state.service.update_processed_item_ecommerce_handoff(
            item_id,
            payload,
        )

    @api_router.get("/dashboard-metrics", response_model=DashboardMetrics)
    async def get_dashboard_metrics() -> DashboardMetrics:
        return await app.state.service.get_dashboard_metrics()

    @api_router.get("/gaylords", response_model=list[GaylordRecord])
    async def get_gaylords() -> list[GaylordRecord]:
        return await app.state.repository.list_gaylords()

    @api_router.post("/gaylords", response_model=GaylordRecord)
    async def create_gaylord(payload: GaylordCreateRequest) -> GaylordRecord:
        return await app.state.service.create_gaylord(payload)

    @api_router.patch("/gaylords/{gaylord_id}", response_model=GaylordRecord)
    async def update_gaylord_fullness(
        gaylord_id: str,
        payload: GaylordFullnessUpdateRequest,
    ) -> GaylordRecord:
        return await app.state.service.update_gaylord_fullness(gaylord_id, payload)

    app.include_router(api_router)

    return app


# module-level app instance so `uvicorn backend.main:app` works without a
# factory call.  tests use create_app() directly to inject settings.
app = create_app()


def build_capture_connect_url(
    *,
    request: Request,
    session_id: str,
    session_token: str,
) -> str:
    # respect reverse proxy headers so the connect url works from the client
    # side even when the app is behind nginx or a load balancer.
    forwarded_proto = request.headers.get("X-Forwarded-Proto")
    forwarded_host = request.headers.get("X-Forwarded-Host")
    scheme = forwarded_proto or request.url.scheme
    host = forwarded_host or request.headers.get("host") or request.url.netloc
    return f"{scheme}://{host}/capture/{session_id}?token={session_token}"
