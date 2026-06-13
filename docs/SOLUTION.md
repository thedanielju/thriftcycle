# Goodwill Track Solution Plan

Working thesis: build a Goodwill-native operations layer that starts where Goodwill's workflow already becomes structured: the initial Gaylord/category sort. The project should not pretend to replace Goodwill's POS, e-commerce stack, donation website, or transportation process. It should connect those existing pieces with lightweight data capture, AI-assisted routing, automatic tag metadata, and forecast outputs.

## Current Implementation Reality

The repo currently ships:

- a browser-first frontend in `frontend/` that defaults to mock/demo behavior and can call backend endpoints through `frontend/src/services/dataService.ts`
- a shared FastAPI backend in `backend/` with MongoDB-backed persistence, seeded demo records, backend-owned rules evaluation, and dashboard/gaylord/processed-item APIs
- authenticated backend routes in `backend/main.py` for `/demo-items`, `/capture-sessions`, `/intake/classify`, `/price-channel/predict`, `/rules/evaluate`, `/processed-items`, `/dashboard-metrics`, and `/gaylords` (plus public `/healthz` and `/captured-images/{image_id}`)
- a public-demo intake seam that now supports both seeded demo items and backend-owned live iPhone captures: `/intake/classify` accepts known `image_id` values from either source rather than arbitrary browser uploads
- a same-origin `/api` deploy shape that is real at ingress; the current repo-owned config removes browser Basic auth and instead relies on backend API-key handling plus schema-compatible demo data to prove a live backend path
- a same-origin mobile companion path at `/capture/<session_id>?token=...` that joins a backend capture session, sends lightweight live-preview frames, and promotes shutter stills into the production queue
- a review-only e-commerce scope: `ecommerce_candidate` should lead to a draft handoff for staff review, not a live listing or platform-specific publish workflow
- standalone pricing and vision Python modules in `models/` with normalized adapter surfaces used by the shared contracts

Backend and API references below should be read as implemented runtime behavior where they match shipped `backend/` code. Any section that frames backend persistence as future-only is historical planning context.

Current normalized model surfaces:

- the pricing module exposes canonical price/channel output through `models/pricing/price_channel_adapter.py`
- the vision module exposes stable normalized classification through `models/vision/vision_module.py::classify_image()` and `models/vision/intake_adapter.py`

## Current Recommendation

Do not try to build a full donor-to-landfill platform. The 3-minute pitch cannot carry that breadth, and a hackathon implementation will look shallow if every step is touched equally.

Instead, focus on one high-leverage wedge:

> Goodwill loses actionable data between donation receipt and POS/e-commerce sale. The prototype captures commodity-level donation flow at the Gaylord sort, converts it into routing/tag metadata during production, and uses POS/e-commerce/salvage outcomes to forecast staffing, pickup, and disposition decisions.

This lets the team show mastery of the full Goodwill lifecycle while demoing one coherent workflow:

1. A donation arrives and is sorted into a Gaylord using existing Goodwill category codes.
2. The employee scans/creates a Gaylord QR label with RDC number, date opened, and category code.
3. A production station classifies an item, suggests disposition, generates a color-rotation price tag, and marks whether it should go to sales floor, e-commerce, recycling/salvage, or reprocessing.
4. A manager dashboard shows inventory flow, predicted overflow, staffing need, and expected downstream route based on POS/e-commerce outcomes.
5. The pitch closes by showing that this data can plug into existing Goodwill POS/DGR, online-resale review workflows, and Product-On-Hand transportation reporting.

## Decisions Locked From Team Discussion

- Primary product surface: employee production tool.
- Secondary product surface: manager dashboard for forecasting, POS-informed pricing/routing, and operational proof.
- Donor guidance: future extension only, unless there is extra time for a small kiosk/drop-off concept.
- Demo mechanic: judges can give a random number to select an example item image from a prepared pool. The system classifies it, maps it to a Goodwill commodity/category route, generates tag metadata, and updates the dashboard.
- Team shape: four undergraduate CS students, one design/frontend lead and three backend/model/data coders.
- Core differentiator: not "we classify clothes." The differentiator is "we turn classification into Goodwill-native production decisions: Gaylord category, color tag, price metadata, e-commerce route, pull schedule, POS feedback, and downstream circularity."

## Confirmed Workflow Overview

This is the clearest way to explain the project internally:

1. Donation is sorted using Goodwill-style category codes.
   - Existing infrastructure: employees already sort donations into broad commodity categories such as `B - Books`, `S - Shoes`, `C - Cloth`, `M - Miscellaneous`, `L - Linens`, and `E - Electrical`.
   - LSSD role: assist or validate category coding with an item-intake classifier. Do not require the model to replace employee judgment. Manual selection and override remain first-class.

2. Employee scans or creates a Gaylord QR label.
   - Existing infrastructure: Gaylords, RDC/location number, date opened, category labels, Product-On-Hand counts.
   - LSSD role: create the digital bridge from physical container to later production outcomes. The QR/container record stores `gaylord_id`, `rdc_number`, `location_id`, `category_code`, `date_opened`, `fullness_percent`, and `status`.

3. Production station further classifies, prices, routes, and tags items.
   - Existing infrastructure: employees inspect, price, tag, hang, route to sales floor/e-commerce/salvage/trash, and follow color rotation.
   - LSSD role: this is the main product. The employee interface shows item classification, condition, route recommendation, POS-informed price/channel prediction, color tag metadata, pull schedule, a review-only e-commerce handoff preview when relevant, and constrained operator actions.

4. Manager dashboard shows operational consequences.
   - Existing infrastructure: Goodwill likely already has POS/DGR reports and may have dashboards for sales and production. Public process documents also show manual or emailed Product-On-Hand reporting.
   - LSSD role: not "Goodwill has no dashboards." The claim is that existing POS dashboards see what sold after production, while LSSD adds the missing pre-sale data layer: Gaylord flow, production routing, e-commerce candidates, salvage/recycling disposition, overflow risk, staffing need, and pickup priority.

The target architecture is therefore:

- Two frontend surfaces: employee production interface and manager dashboard.
- Two models: item intake/category classifier and POS price/channel predictor.
- One shared backend/database.
- One Goodwill-specific rules layer.

## What The Hackathon Seems To Want

The problem statement asks teams to improve the full lifecycle of donated items: donor decision-making, collection, sorting, distribution, resale, recycling, and disposal. The ceremony deck breaks Goodwill's track into three directions:

- Smart donation guidance.
- Predictive operations and staffing.
- Efficient sorting and redistribution.

The judging constraint is different from the problem scope. A winning 3-minute pitch should not demo three separate products. It should demo one system that makes the full lifecycle more measurable.

The best answer is therefore:

- Primary build: efficient sorting and redistribution.
- Secondary proof: predictive operations and staffing.
- Optional small surface: donor guidance, only as an input/output of the same routing system.

This is stronger than a donor-only app because it uses Goodwill's actual operational infrastructure: RDC numbers, Gaylords, category codes, color tags, pull schedule, POS retention, e-commerce handoff, Product-On-Hand reporting, and recycling partners.

## Specific Pain Points To Target

### Pain Point 1: Intake data is too coarse

Existing infrastructure reference:

- Donation attendants use a Daily Donor Log.
- One donor equals one tally in an hourly time slot.
- Donations are physically sorted into broad Gaylord categories.
- Gaylord labels can include RDC number, date opened, and category code.
- Category codes in the public Goodwill RDC process are B, S, C, M, L, and E for Books, Shoes, Cloth, Miscellaneous, Linens, and Electrical.

Problem:

Goodwill can count donors, and it can eventually see POS sales, but it may not know enough about category flow at the point where material enters the building. That makes staffing, storage, pickup, and downstream planning reactive.

Prototype response:

- Scan/create a QR label for each Gaylord.
- Store RDC number, location, date opened, category code, fullness, and destination.
- Convert the current 4 PM Product-On-Hand report from email/manual count into a dashboard/export.

Pitch line:

> "We are not asking Goodwill employees to inventory every donated sock at the curb. We start at the first place they already categorize material: the Gaylord."

### Pain Point 2: Sorting knowledge is local and inconsistent

Existing infrastructure reference:

- Employees sort raw material into store use, salvage, or trash.
- Production workers inspect, categorize, price, tag, hang, and prepare donated goods.
- Higher-value items may require internet/company-tool research.
- E-commerce staff sort, evaluate, research, photograph, list, pack, and ship items.

Problem:

Disposition decisions depend on staff expertise and time. New employees may not know whether an item should go to sales floor, e-commerce, outlet, Dell/electronics recycling, textile salvage, book salvage, plastic film recycling, or trash.

Prototype response:

- AI/rules assistant takes item photo or item notes.
- It recommends category, condition grade, route, and confidence.
- It exposes reasoning and lets employees override.
- It keeps routing options aligned to Goodwill's actual channels.

Pitch line:

> "The model does not replace the processor. It turns Goodwill's existing routing playbook into a fast second opinion."

### Pain Point 3: Tag metadata is operationally valuable but underused upstream

Existing infrastructure reference:

- Goodwill uses color tags and price stickers.
- The public Goodwill AZ guide uses six color tags: blue, purple, pink, green, yellow, and orange.
- A color stays on the floor for a five-week cycle, receives markdowns, then is pulled and sent to a Retail Operations Center.
- GGW policy says merchandise without colored plastic string and/or pricing sticker intact cannot be sold and must be reprocessed.
- Vendor systems like Solutions DGR, Celerant, iVend, and POSDATA support barcoding, color rotations, production, POS reporting, and inventory/tag workflows.

Problem:

Color tags are not just customer-facing discounts. They encode production date, aging, markdown schedule, pull schedule, reprocessing risk, and sell-through measurement. A solution that auto-generates tag metadata can connect production to downstream forecasting.

Prototype response:

- Generate a mock Goodwill-style tag with price, color, category, production date, pull date, barcode/QR, and route.
- Automatically compute markdown/pull schedule.
- Mark missing/damaged tags as reprocess-required.
- Feed tag and sale outcome into forecast models.

Pitch line:

> "Color rotation is already Goodwill's inventory aging system. We make it legible to forecasting."

### Pain Point 4: POS data starts after the hardest decisions

Existing infrastructure reference:

- GGW stores sales data in the POS system for 4 years.
- GGW retains donation/productivity tracking forms for 6 months.
- Daily register details are retained for 90 days.
- Transfer records among stores are retained for 3 months.
- Rewards Club and color/category promotions imply customer/category data exists after sale.

Problem:

POS data tells Goodwill what sold, but not necessarily what was rejected, salvaged, delayed, or misrouted before sale. That creates a blind spot for donation quality and staff workload.

Prototype response:

- Create a demo dataset linking donation/Gaylord category, production route, tag metadata, POS sale/e-commerce sale/salvage outcome.
- Train or simulate a predictive model that recommends category-level staffing and pickup needs.
- Use POS outcomes to tune future routing and price suggestions.

Pitch line:

> "The POS knows what sold. Our layer records what had to happen before it could sell."

### Pain Point 5: E-commerce is valuable but labor-intensive

Existing infrastructure reference:

- GGW had 86,699 e-commerce transactions and sold 119,908 e-commerce items in 2023.
- GGW has an e-commerce operation and named e-commerce leadership.
- GGW publicly links online sales to eBay, Amazon, and ShopGoodwill.com.
- Public Goodwill e-commerce roles include sorting, evaluating, researching, photographing, listing, customer communication, packing, and shipping.

Problem:

Not every high-quality item belongs on a store shelf, but e-commerce listing takes labor. Route too much to e-commerce and the channel bottlenecks. Route too little and Goodwill leaves value on the table.

Prototype response:

- Add "e-commerce candidate" routing with estimated margin and reason.
- Generate a review-ready draft handoff with title/category/condition notes for downstream staff.
- Keep human review before any downstream listing or external handoff.
- Use e-commerce outcomes as model feedback.

Pitch line:

> "E-commerce is not a magic bucket. We route there only when expected value beats the extra listing, storage, and shipping work."

### Pain Point 6: Recycling and salvage need better material-level routing

Existing infrastructure reference:

- GGW reported recycling computers/parts with Dell, paper, glass, plastic bags, rigid plastics, and keeping 48.6M pounds out of area landfills in 2024.
- GGW green initiatives include Dell Reconnect, book salvage, and textile salvage.
- Goodwill's national pilots include AI dynamic pricing, AI donation sorting/pricing assistants, AI vision/automation processing, advanced sorting and grading, end-of-use textile circularity, and reuse/sortation.

Problem:

The circular economy win is not just "sell more." It is also routing unsold or unsuitable material to the right downstream path instead of generic trash.

Prototype response:

- Include disposition categories for textile salvage, book salvage, Dell/electronics recycling, plastic film/Trex-like recycling, paper, glass, rigid plastic, outlet, and trash.
- Show landfill diversion by category.
- Use category/container counts to forecast downstream partner volume.

Pitch line:

> "The system is not optimized only for resale. It is optimized for the best available circular path."

## Proposed Product

Working name: LSSD until the team chooses a final product name.

One-line description:

> LSSD is a Goodwill-native routing and forecasting layer that turns Gaylord-level sorting, production tags, and POS/e-commerce outcomes into better staffing, pricing, routing, and landfill-diversion decisions.

Core users:

- Donation attendant: labels/sorts Gaylords with minimal extra work.
- Production associate: receives category/price/route suggestions and prints/scans tags.
- Store manager: sees category flow, staffing needs, pull schedule, and pickup risk.
- E-commerce associate: receives high-value candidates with draft metadata.
- Transportation/warehouse manager: receives Product-On-Hand and pickup priority outputs.

Non-users:

- Do not center the main demo on donors. Donor guidance can be a small pre-check, but the stronger story is operational infrastructure.

## Classification Model Strategy

### Best Path For Tomorrow

Use a pre-trained/open clothing classifier or zero-shot vision model for the live demo, then wrap it in Goodwill-specific rules and metadata. Do not depend on training a full model from scratch overnight.

Recommended item-intake model path:

- Primary: use an open Hugging Face clothing classifier trained on secondhand clothing images.
- Fallback: use OpenCLIP/CLIP zero-shot classification over a controlled label set.
- Reliability layer: use a curated pool of 12-20 demo images with precomputed expected outputs, selected by judge-provided random number.
- Goodwill layer: map the model's fine-grained clothing output to Goodwill operational fields.

Why this is defensible:

- The model surface is only one part of the system.
- The Goodwill-specific value is the routing and metadata layer after classification.
- Public model cards and datasets make the open-source story stronger than a black-box "AI magic" claim.
- Controlled sample selection prevents demo failure while still letting judges participate.

### Candidate Data/Model Options

| Option | Use | Pros | Cons | Recommendation |
|---|---|---|---|---|
| Wargon Clothing Classifier on Hugging Face | Pre-trained secondhand clothing classifier | Apache 2.0 model, trained on secondhand clothing images, 27 clothing classes, reported 73% validation accuracy | Clothing only; not books/electronics/housewares | Best primary option for demo clothing classification |
| Fashion-MNIST | Quick training benchmark | MIT license, easy to train, 60k train/10k test, 10 classes | 28x28 grayscale product images; looks toy-like and not Goodwill-realistic | Use only as a backup training proof, not the main demo |
| Open Images | Broad item categories | Creative Commons Attribution images, large-scale, broad object labels | More setup and label filtering; not secondhand-specific | Good stretch/fallback for non-clothing categories |
| OpenCLIP/CLIP zero-shot | No training required | Can classify arbitrary item labels quickly | May be less consistent; needs careful labels | Good fallback and non-clothing support |

Sources to cite if needed:

- Wargon Clothing Classifier model card: `https://huggingface.co/wargoninnovation/wargon-clothing-classifier`
- Fashion-MNIST repository/license: `https://github.com/zalandoresearch/fashion-mnist`
- Open Images paper: `https://arxiv.org/abs/1811.00982`

### Model Output Should Not Be The Final Product Output

The model should output something like:

```json
{
  "fine_class": "winter jacket",
  "confidence": 0.84
}
```

LSSD should transform that into Goodwill-native operational fields:

```json
{
  "category_code": "C",
  "category_label": "Cloth",
  "condition": "good",
  "route": "ecommerce_candidate",
  "price_band": "$24.99-$39.99",
  "tag_color": "blue",
  "production_date": "2026-04-18",
  "markdown_date": "2026-05-15",
  "pull_date": "2026-05-22",
  "ecommerce_note": "Outerwear item; check brand, zipper, stains, and shipping margin.",
  "staff_override_allowed": true
}
```

This distinction matters in the pitch. Most teams can classify images. Fewer teams will connect classification to the actual Goodwill production system.

## Two-Model Architecture

The prototype should be described as two models plus a Goodwill rules layer. This gives the technical team clear ownership and keeps the pitch from sounding like a generic classifier.

### Model 1: Item Intake Classifier

Purpose:

- Classify the donated item image/text.
- Map item to Goodwill commodity/category code.
- Estimate condition and special handling needs.
- Recommend first route: sales floor, e-commerce candidate, salvage/recycling, reprocess, or special handling.

Inputs:

- Item image.
- Optional staff note.
- Optional selected Gaylord category.

Outputs:

- Fine-grained item label.
- Goodwill category code: `B`, `S`, `C`, `M`, `L`, `E`, or extension category.
- Condition: good, fair, damaged, unsafe/unknown.
- Route recommendation.
- Confidence and missing-information prompt.

Primary owner:

- Classifier/model teammate.

Demo requirement:

- Must work reliably on a curated pool of item images.
- Should allow a judge to pick a random image number.
- Should have deterministic fallback outputs for the demo pool.

### Model 2: POS Price And Channel Predictor

Purpose:

- Predict price band and best channel using historical Goodwill-shaped outcome data.
- Show that LSSD can learn from POS, e-commerce, and salvage outcomes rather than only guessing from an image.

Inputs:

- Item category.
- Condition.
- Brand/value signal when available.
- Store/location.
- Tag color/date.
- Mock historical POS sell-through by category/color/store.
- Mock e-commerce sale price and listing-cost features.
- Mock salvage/recycling disposition outcomes.

Outputs:

- Suggested price band.
- Suggested route/channel: floor, e-commerce, outlet, salvage/recycling.
- Expected sell-through or confidence.
- Pull/markdown schedule metadata.
- Explanation: "priced this way because category sell-through is high/low, item is high-value, e-commerce margin is favorable/unfavorable, or salvage is better."

Primary owner:

- Backend/model teammate or backend coder paired with classifier owner.

Demo requirement:

- Can be a lightweight regression/rules hybrid over mock data.
- Must visibly use POS/e-commerce/salvage history in the dashboard.
- Should not imply Goodwill uses our exact model today.

### Rules Layer Between Models And Goodwill Workflow

The rules layer is what makes the project Goodwill-specific:

- Maps model labels to Gaylord category codes.
- Enforces accepted/not-accepted and special-handling constraints.
- Computes color rotation and pull dates.
- Blocks tax valuation claims.
- Keeps staff override available.
- Formats output for POS/DGR, e-commerce drafts, and Product-On-Hand reports.

Pitch line:

> "The classifier identifies the item. The POS model predicts value and channel. The rules layer makes both outputs usable inside Goodwill's existing production workflow."

### Demo Item Pool

Create a small image pool that includes:

- High-value jacket or outerwear: routes to e-commerce candidate or premium sales floor.
- T-shirt or blouse: routes to standard sales floor with normal tag.
- Jeans/trousers: routes to sales floor with category/size metadata.
- Damaged textile/linen: routes to textile salvage.
- Shoes: maps to `S - Shoes`, rubber-band/pair check, route to floor or e-commerce depending condition.
- Book: maps to `B - Books`, route to resale or book salvage.
- Small electronics item: maps to `E - Electrical`, route to test/special handling/Dell recycling if not saleable.
- Miscellaneous houseware: maps to `M - Miscellaneous`, route to floor, e-commerce, or glass/rigid plastic recycling.

If the primary model only handles clothing, non-clothing examples can use zero-shot CLIP or a rules/text fallback. The pitch should say the model is modular: clothing classifier today, broader Goodwill item classifier as more local data is collected.

### Training/Fine-Tuning Claim

Safe claim:

> "For the hackathon prototype, we use an open secondhand-clothing classifier and map its output into Goodwill's actual commodity codes and routing rules. With GGW data, the same pipeline can be fine-tuned on local production outcomes, POS sell-through, e-commerce sale prices, and salvage decisions."

Avoid claiming:

- "We trained a production-ready Goodwill classifier."
- "The model knows all local Goodwill rules."
- "The model autonomously prices or disposes of goods."

## Demo Scope For 3 Minutes

The demo must be one loop, not a feature tour.

Recommended demo story:

1. "A donation comes in at a GGW-modeled Retail Donation Center."
2. "A judge gives a random number, selecting one prepared donated-item image from the demo pool."
3. "The model classifies the image, and LSSD maps it to a Goodwill category code and Gaylord."
4. "The employee selects RDC 014, category C for Cloth, and opens/updates a Gaylord label."
5. "At production, the system suggests route and price metadata, then generates a blue tag with price, production date, markdown date, pull date, and barcode."
6. "A second example routes damaged/unsellable material to textile salvage instead of wasting shelf labor."
7. "The manager dashboard updates: Cloth Gaylord 82 percent full, e-commerce candidates up, predicted pickup priority tomorrow, and staffing recommendation based on POS sell-through and incoming category volume."

Do not demo all of donor guidance, every category, every partner, all analytics, and all e-commerce. Show two items and one manager dashboard.

## Three-Minute Pitch Structure

### 0:00-0:20 Problem

Goodwill of Greater Washington processed over 1 million household-goods donations in 2024. The hard part is not getting donations; it is turning unpredictable mixed goods into the right path: resale, e-commerce, outlet, salvage, recycling, or disposal.

### 0:20-0:45 Infrastructure mastery

Goodwill already has the pieces: donor logs, tax receipts, Gaylords, RDC numbers, category codes like B/S/C/M/L/E, color tags, POS data, e-commerce, Product-On-Hand reports, transportation, and recycling partners like Dell. The gap is that these pieces are not connected early enough.

### 0:45-1:45 Demo

Ask for a random number. Show the selected item image, classification, Goodwill category mapping, Gaylord QR intake, production routing assistant, auto-generated color tag, e-commerce/recycling disposition, and dashboard update.

### 1:45-2:20 Predictive layer

Explain that POS/e-commerce outcomes feed a category-level forecast: expected donation volume, category mix, staffing need, Gaylord capacity, pickup priority, and downstream recycling/salvage load.

### 2:20-2:45 Impact

Less unusable inventory reaches the wrong station. Staff spend less time reprocessing. Managers see overflow before it happens. Valuable items reach e-commerce faster. Unsellable goods move to circular partners instead of generic waste.

### 2:45-3:00 Open-source close

The prototype is open source, configurable for local Goodwills, exportable to CSV/API/email, and designed to fit existing POS/DGR systems rather than replace them.

## Q&A Prep

### Why not start with donor guidance?

Donor guidance is useful, but donors are outside Goodwill's controlled workflow and real-time category demand is only valuable if Goodwill can measure intake. The highest leverage starting point is the first structured staff step: Gaylord category sorting. Donor guidance can be added once category demand and capacity are measurable.

### Does this require every item to be inventoried?

No. The system starts at category/container level, because that matches Goodwill's existing process. Item-level records are only created when an item reaches production, e-commerce, or special routing.

### Does this replace the POS?

No. It exports and imports around POS/DGR systems. Existing vendors already support barcodes, color rotations, production, POS, and reports. The prototype is a lightweight layer that connects early intake and downstream outcomes.

### How does the predictive model work without private GGW data?

The demo uses mock GGW-shaped data based on public workflow fields. In deployment, it would train on GGW's actual POS sales history, donation/productivity forms, Product-On-Hand reports, e-commerce outcomes, weather, holidays, and local university move-out calendars.

### What is the AI actually doing?

AI assists with item/category recognition, condition triage, route recommendation, price/handoff draft generation, and manager-readable explanations. Rules enforce local Goodwill policy for prohibited items, tax receipt limitations, recycling channels, and constrained staff override.

### What happens when the model is wrong?

Employees override it. The override is recorded as training feedback. The system is a decision-support layer, not an autonomous pricing or disposal system.

## Implementation Plan

### Recommended Tech Stack

Use the stack that matches shipped repo reality and keeps the demo reliable:

- Frontend: Vite + React.
- Styling/UI: Tailwind or plain CSS components.
- Backend/model API: Python FastAPI (`backend/`).
- Data: MongoDB via the backend repository layer.
- Model integration: Python adapters and deterministic fallbacks behind shared contracts.
- Deployment shape: single origin with frontend at `/` and backend under `/api/*`.

Why this stack:

- React/Vite supports a polished operations UI quickly.
- FastAPI keeps model-facing code and API contracts in one place.
- Mongo-backed persistence already ships in this repo and supports seeded demo records.
- Mock-first fallback still exists in the frontend so local demos can run even when the backend is unavailable.

Fallback stack if time collapses:

- Streamlit single app with precomputed model outputs and a dashboard.
- This is less polished, but it is the fastest way to keep model + UI + data in one place.

### Frontend / Demo UI

Build three screens:

- Gaylord Intake: location/RDC, category code, date opened, fullness, QR label.
- Production Station: item image/text, predicted category/condition/route, generated tag, station attribution, and constrained operator actions.
- Manager Dashboard: category volume, pull schedule, e-commerce candidates, POH pickup priority, staffing recommendation, landfill diversion.

### Backend / Data

Use the shipped backend collections/contracts that already exist in repo runtime:

- `demo_items`
- `intake_predictions`
- `price_channel_predictions`
- `rules_results`
- `processed_items` (including optional nested `ecommerce_handoff` for accepted `ecommerce_candidate` items)
- `gaylords`
- `model_runs`

### Model / Algorithms

Minimum viable:

- Rule-based category/disposition routing.
- Deterministic color tag rotation based on date.
- Simple price band lookup by category/condition.
- Forecast simulation using mock historical donation/POS/e-commerce data.
- Two-model framing even if one model is rule-backed for the demo: item intake classifier plus POS price/channel predictor.

Stretch:

- Vision/language model classification for item photo.
- Review-only e-commerce handoff draft.
- Confidence scoring and staff override learning.
- Forecasting model using weather/holiday/event features.

### Integrations To Simulate

- POS/DGR export: CSV of tags/sales/category outcomes.
- E-commerce handoff: review-ready draft metadata for downstream online-resale workflows.
- Transportation export: Product-On-Hand email/list.
- Donor guidance export: location-specific category needs.

## Shared Vocabulary And Contracts

Everyone should use these names unless the whole team changes them. The goal is to let each workstream build in parallel and merge through stable JSON contracts. Use `snake_case` for JSON fields and lowercase enum values.

### Category Codes

| Code | Label | Notes |
|---|---|---|
| `B` | Books | resale or book salvage |
| `S` | Shoes | pair check/rubber-band note |
| `C` | Cloth | clothing and many textiles |
| `M` | Miscellaneous | housewares, toys, odd goods |
| `L` | Linens | bedding, towels, soft home goods |
| `E` | Electrical | electronics, small appliances, test/special handling |
| `EXT` | Extension | use only when demo needs a category outside the public code list |

### Enums

Use these values for consistency:

```ts
type Condition = "excellent" | "good" | "fair" | "damaged" | "unsafe_unknown";
type Route = "sales_floor" | "ecommerce_candidate" | "outlet" | "textile_salvage" | "book_salvage" | "electronics_recycling" | "plastic_film_recycling" | "glass_recycling" | "rigid_plastic_recycling" | "paper_recycling" | "trash" | "reprocess" | "special_handling";
type GaylordStatus = "open" | "full" | "picked_up" | "processing" | "closed";
type TagColor = "blue" | "purple" | "pink" | "green" | "yellow" | "orange";
```

### Core Objects

```json
{
  "gaylord": {
    "gaylord_id": "GL-20260418-014-C-001",
    "rdc_number": "014",
    "location_id": "GGW-DC-01",
    "category_code": "C",
    "category_label": "Cloth",
    "date_opened": "2026-04-18",
    "fullness_percent": 82,
    "status": "open",
    "qr_payload": "lssd://gaylord/GL-20260418-014-C-001"
  },
  "item": {
    "item_id": "ITEM-0007",
    "image_id": "demo-07",
    "gaylord_id": "GL-20260418-014-C-001",
    "fine_class": "winter jacket",
    "category_code": "C",
    "condition": "good",
    "brand_signal": "Patagonia",
    "staff_note": "zipper works, no visible stains"
  },
  "intake_prediction": {
    "item_id": "ITEM-0007",
    "fine_class": "winter jacket",
    "category_code": "C",
    "condition": "good",
    "route_hint": "ecommerce_candidate",
    "confidence": 0.84,
    "missing_information": ["confirm brand authenticity", "check zipper"]
  },
  "price_channel_prediction": {
    "item_id": "ITEM-0007",
    "recommended_route": "ecommerce_candidate",
    "recommended_price": 34.99,
    "price_low": 24.99,
    "price_high": 39.99,
    "expected_sell_through": 0.68,
    "expected_margin_dollars": 18.50,
    "expected_margin_rate": 0.53,
    "explanation": "Outerwear has strong e-commerce outcomes and the brand signal is high-value."
  },
  "tag": {
    "tag_id": "TAG-0007",
    "item_id": "ITEM-0007",
    "tag_color": "blue",
    "price": 34.99,
    "production_date": "2026-04-18",
    "markdown_date": "2026-05-16",
    "pull_date": "2026-05-23",
    "barcode_payload": "THRIFTCYCLE|TAG-ITEM-0007|GGW-DC-01|C|BLUE|2026-04-18|34.99|ECOMMERCE_CANDIDATE"
  }
}
```

### Implemented API Boundary
These endpoints are implemented in `backend/main.py` and are the shared service boundary used by the frontend when `VITE_API_BASE_URL` is configured:

- `GET /healthz`: public backend health response.
- `GET /demo-items`: demo item/image metadata (API-key protected).
- `POST /capture-sessions`, `GET /capture-sessions/{session_id}`, `POST /capture-sessions/{session_id}/connect`, `POST /capture-sessions/{session_id}/images`: same-origin iPhone capture-session lifecycle (API-key protected).
- `GET /captured-images/{image_id}`: public image bytes for already-created backend capture records.
- `POST /intake/classify`: intake/classification response for seeded demo items and backend-owned live captures (API-key protected).
- `POST /price-channel/predict`: price/channel response (API-key protected).
- `POST /rules/evaluate`: canonical rules evaluation (API-key protected).
- `POST /processed-items`: processed-item persistence (API-key protected).
- `GET /gaylords`, `POST /gaylords`, `PATCH /gaylords/{gaylord_id}`: Gaylord state reads/writes (API-key protected).
- `GET /dashboard-metrics`: manager dashboard payload (API-key protected).

### Dashboard Metrics

Minimum manager dashboard should show:

- Open Gaylords by category and fullness.
- Items processed today.
- E-commerce candidates today.
- Reprocess-required items.
- Salvage/recycling weight or count estimate.
- Predicted pickup priority.
- Predicted staffing need by category.
- POS-informed expected revenue by route.

## Parallel Workstreams

The workstreams are designed to run in parallel. Each person owns a deliverable that can work with mocks first and integrate later.

| Person | Primary ownership | Output needed by others |
|---|---|---|
| Alex | POS price/channel predictor | `price_channel_prediction` JSON, mock POS/e-commerce/salvage dataset, explanation strings |
| Liam | Item intake/category classifier and all database/API work | `intake_prediction` JSON, demo image pool, FastAPI/database endpoints, persistent objects |
| Stacy | Frontend/design mockups and reference design | employee production UI, manager dashboard UI, Figma/diagrams/screenshots, demo visual flow |
| Daniel | Project direction, Goodwill rules/data layer, pitch, integration management | category/routing rules, color tag schedule, shared contracts, pitch/Devpost, final integration decisions |

Integration rule:

- Every workstream should first ship a mockable interface. The frontend should work with sample JSON. Models should return JSON without needing the full app. The backend should store sample objects without waiting for real model outputs. Daniel should keep the shared contracts stable.

Individual detailed plans:

- See `models/pricing/README.md` for pricing module behavior and operational constraints.
- See `models/vision/README.md` for vision module behavior, adapter scope, and test constraints.
- See `frontend/README.md` for frontend-local setup and run commands.
- See the architecture section in `README.md` for current cross-module architecture and backend/frontend integration reality.

## What To Avoid

- Do not pitch a generic "AI donation app."
- Do not imply Goodwill has one national software system.
- Do not assume item-level inventory exists at intake.
- Do not assign tax values to donated goods.
- Do not make blockchain, voice, or hardware central unless it directly improves the Goodwill workflow.
- Do not spend the pitch explaining technical architecture before the operational problem is clear.
- Do not claim GGW uses a specific POS vendor unless confirmed.

## References To Cite From `goodwill-existing-infrastructure.md`

- GGW 2024 scale: 1,050,590 donations, 22 retail stores, 1 e-commerce operation, 1 Donation Express location, 1 Sustainability Center, 48.6M pounds diverted.
- GGW 2023 e-commerce: 86,699 transactions and 119,908 items sold.
- Retail Donation Center procedure: donor log, receipt, bins, gloves, Gaylords, category sorting.
- Gaylord category codes: B, S, C, M, L, E.
- Product-On-Hand report: 4 PM count, email to managers/Transportation, priority pickup list.
- Color rotation: six colors, five-week cycle, markdown, $2 Thursday, week-six pull.
- GGW POS retention: sales data 4 years, donation/productivity forms 6 months, transfer records 3 months.
- E-commerce workflow: sort, evaluate, research, photograph, list, pack, ship.
- Recycling channels: Dell computers/parts, paper, glass, plastic bags, rigid plastics, book salvage, textile salvage.
- Vendor infrastructure: Solutions DGR, Celerant, iVend, POSDATA all validate that Goodwill-compatible POS/DGR systems use production, barcodes, color rotations, donation data, and reporting.

## Open Decisions

1. Final product name after the hackathon team name `LSSD`.
2. Exact demo item pool and labels, deferred to the classifier owner.
3. Whether the production station shows image upload, typed item notes, or both.
4. Forecast depth: simple dashboard simulation or actual trained model over mock data.
5. Whether to include donor kiosk as a static "future extension" panel in the deck only.

## Current Best Next Step

Build the demo around the production associate and manager, with Gaylord intake as the opening move:

- Gaylord QR label proves infrastructure mastery.
- Production tag generation creates the most visual "aha" moment.
- Dashboard forecast proves systems-level impact.
- E-commerce/recycling routes prove circular-economy scope.
