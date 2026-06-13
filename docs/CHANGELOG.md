# Changelog

## 2026-04-19

- Added a real `backend/` FastAPI package with MongoDB-backed repositories, canonical Pydantic contracts, backend-owned rules execution, and API routes for demo items, predictions, processed items, gaylords, and dashboard metrics.
- Added `backend/scripts/seed_mongo.py` to bootstrap indexes plus seeded `demo_items` and `gaylords` into Atlas.
- Wired `frontend/src/services/dataService.ts` to the shared backend for rules evaluation, processed-item acceptance, and gaylord writes while preserving mock fallback.
- Reconciled truth and schema docs so the backend/database layer is documented as shipped code instead of planned-only architecture.
- Added the initial database strategy note describing the planned MongoDB and FastAPI integration path for future backend work.
- Defined the recommended MongoDB collections, document shapes, and integration seams for future persistence work.
- Clarified that MongoDB is intended for model-script outputs and run metadata, not direct frontend access, model weights, or large raw image binaries.
- Reconciled the strategy note, `database/unified_schema.md`, and the architecture notes to separate frontend mock fallback behavior from the shipped backend-backed runtime.
- Locked documentation assumptions around normalized margin fields, net-first dashboard KPI naming, route-code breakdown keys, backend-owned future rules execution, and `> 90` / `> 80` / `> 60` pickup thresholds.
- Added an optional Google Vision credential-validation / live-smoke path on the vision module surface while keeping default automated tests offline.
- Split the frontend by top-level tab surface so the production build no longer emits the previous Vite chunk-size warning.

## 2026-04-18

- Rebranded the app from LSSD to ThriftCycle in user-facing copy and package metadata; the demo domain is `thriftcycle.tech`.
- Updated Goodwill tag copy to describe the preview as Goodwill-style rather than a confirmed GGW internal tag format.
- Enriched demo tag payloads with operational ThriftCycle fields: tag id, location, category, color, production date, price, and route.
- Added public-channel mock coverage for Dell Reconnect electronics recycling, Trex plastic film recycling, glass recycling, rigid plastic recycling, paper/cardboard recycling, and book salvage.
- Added manager dashboard exception tracking for unsafe electronics, missing/reprocess tags, overfull containers, stale containers, and manual review needs.
- Added route chart count labels and container label/status-band cues for denser operations visibility.
- Standardized landfill diversion calculations as an explicit demo estimate across static and live dashboard metrics.
