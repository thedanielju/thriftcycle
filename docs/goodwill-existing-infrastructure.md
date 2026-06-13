---
tags: [project/active, research, goodwill, hackathon]
---

# Goodwill Existing Infrastructure for Problem Statement 4

This note maps Goodwill's existing donation, donated-goods retail, e-commerce, sorting, logistics, recycling, and data infrastructure for George Hacks / Reboot the Earth 2026 Track 3, Problem Statement 4. The problem asks teams to improve donation collection, sorting, and distribution while reusing existing infrastructure. The ceremony deck frames the track as Goodwill of Greater Washington and emphasizes open source, open data, original work, attribution, code quality, and documentation.

## Executive Summary

Goodwill is not one centralized retail chain with one uniform inventory system. Goodwill Industries International supports a network of roughly 150 local Goodwill organizations, and each regional Goodwill operates its own stores, donation centers, leadership, policies, partners, and technology choices. Goodwill of Greater Washington is the local partner for this hackathon track.

The most important infrastructure insight is that the early donation flow is usually not item-level digital inventory. Public process documents show donation attendants counting donors by hour, offering blank tax receipts, sorting donations into physical bins and Gaylords by broad commodity type, and reporting product-on-hand counts to managers and transportation. Item-level data appears later, during production, pricing, tagging, POS sale, e-commerce listing, or recycling/salvage bundling.

A strong hackathon solution should therefore avoid assuming that Goodwill already has a complete item-level dataset at donation time. It should add lightweight data capture where Goodwill already has touchpoints: donor guidance before drop-off, donation-center intake, Gaylord/container labeling, production/pricing stations, e-commerce triage, sales-floor rotation, transportation pick-up planning, and downstream salvage/recycling routing.

## Hackathon Context

Problem Statement 4 is "Rethinking Donation Systems for a Circular Economy." It identifies several operational issues:

- A large share of donations arriving at distribution centers are unsuitable for resale.
- Sorting and diversion are time-intensive and strain staff.
- Donation volumes and item categories fluctuate by location and time.
- Staffing, storage, and downstream processing are hard to anticipate.
- Donors lack clear guidance on what items are useful.

The ceremony deck's Track 3 slide names Goodwill of Greater Washington and gives three recommended solution directions:

- Smart donation guidance: help donors understand what is needed and reduce unusable donations.
- Predictive operations and staffing: forecast donation volume and categories to improve staffing and logistics.
- Efficient sorting and redistribution: streamline sorting and better route items to resale, reuse, or recycling.

The ceremony deck also states that submissions must use open source, open data, original work, proper attribution for dependencies, and acceptable code/documentation standards.

## Source Confidence Levels

The infrastructure below is organized by confidence level:

- Confirmed Goodwill-wide: direct Goodwill Industries International public pages and annual reports.
- Confirmed local GGW: Goodwill of Greater Washington annual reports, policies, contact pages, and public program pages.
- Confirmed public operating examples: public training documents and job descriptions from other Goodwill regions. These are useful because Goodwills share a donated-goods retail model, but they are not guaranteed to exactly match GGW.
- Vendor-public digital infrastructure: POS, DGR, donor kiosk, production, barcoding, analytics, and e-commerce tools marketed specifically to Goodwill or secondhand retailers. These prove the type of infrastructure Goodwills use, but not GGW's exact stack unless GGW confirms it.
- Inferred: conclusions derived from multiple sources, labeled as inference.

## Organizational Infrastructure

### Goodwill network model

Goodwill Industries International says it supports a network of 150 local Goodwill organizations and that local stores, donation centers, and career centers are run by regional Goodwills with their own CEO, board, policies, and programs. Donation rules vary by local organization, and donors are directed to check local rules for items such as furniture, computers, vehicles, and pickup services.

Design implication: a hackathon solution should be configurable by local Goodwill rather than hard-coded as a national standard. A local admin should be able to edit accepted items, rejected items, priority categories, donation-center capacity, recycling partners, pickup rules, and routing logic.

Sources:

- Goodwill Industries International donation page: https://www.goodwill.org/donors/donate-stuff
- Goodwill Industries International annual report page: https://www.goodwill.org/annual-report/

### Goodwill of Greater Washington scale

Goodwill of Greater Washington reported the following in its 2024 annual report:

- 22 retail stores.
- 1 e-commerce operation.
- 1 Donation Express location.
- 1 Sustainability Center.
- 1,050,590 confirmed household-goods donations.
- 2,479,283 retail-store purchases.
- 764 employees in retail stores and donation centers at the end of 2024.
- 48,621,862 pounds of material kept out of area landfills.
- 1,056,997 donations kept out of area landfills.
- 352,648 pounds of computers and computer parts recycled in partnership with Dell.
- 132,000 pounds of paper recycled.
- 40,000 pounds of glass recycled.
- 67,400 pounds of plastic bags recycled.
- 25,713 pounds of rigid plastics recycled.
- A 46-pounds-per-donation estimate based on a weight study with Goodwill Industries International.

GGW's 2023 annual report adds more detail about e-commerce:

- 21 retail stores and 3 warehouses.
- 986,345 donations of household goods.
- 2,237,203 retail purchases.
- GGW e-commerce completed 86,699 transactions and sold 119,908 items.
- 45,371,870 pounds of material were kept out of area landfills.

Design implication: GGW has enough transaction, donation-count, store, e-commerce, and sustainability data to support forecasting and routing, even if item-level data is incomplete at intake.

Sources:

- GGW 2024 annual report: https://dcgoodwill.org/wp-content/uploads/2025/08/2024_annual_report_250801-web.pdf
- GGW 2023 annual report: https://dcgoodwill.org/wp-content/uploads/2024/06/2023_annual_report_ONLINE.pdf

## Physical Donation Lifecycle

### 1. Before the donor arrives

Existing donor-facing infrastructure includes:

- Goodwill.org national locator and donation guidance.
- Local GGW donation pages and accepted/not-accepted item lists.
- Donation center locator.
- Donation home pickup information.
- Donation drive coordination.
- Vehicle donation program.
- Impact calculator and public sustainability messaging.
- Online shopping/recommerce links.

Goodwill's national guidance makes clear that donation acceptance varies by regional Goodwill. GGW's donation guidelines say the local organization accepts certain categories, cannot accept others for safety/legal/environmental reasons, and asks donors to avoid oversized items when storage is constrained.

GGW's home pickup page says all pickups must be within the GGW service area: District of Columbia; Maryland's Calvert, Charles, Montgomery, Prince George's, and St. Mary's counties; and Virginia's Arlington County, Alexandria City, Fairfax County, Fauquier County, Loudoun County, and Prince William County. It also describes a paid 48-hour priority pickup collaboration with a local hauling service.

Design implication: donor guidance can be personalized by ZIP code, location capacity, current category demand, pickup eligibility, and downstream partner availability. Donor guidance should not simply say "Goodwill accepts clothes"; it should say "this location currently needs these categories, cannot use these items, and has limited capacity for these categories."

Sources:

- GGW donation guidelines: https://mail.donations.dcgoodwill.org/donation2/goodwill-donation-guidelines/
- GGW donation home pickups: https://mail.donations.dcgoodwill.org/donation2/donation-home-pickups/
- GGW donation drives: https://mail.donations.dcgoodwill.org/donation2/donation-drives/

### 2. Donation receipt at a retail donation center

A public Goodwill Retail Donation Center procedure document from Goodwill of Central and Northern Arizona gives a concrete picture of donation-center operations. It is not GGW-specific, but it is highly useful because it shows the actual back-door process Goodwill employees are trained to follow.

The donation center process uses:

- Safety vest, safety glasses, utility gloves.
- Pen, black marker, packing tape.
- Donor log sheet.
- Tax-deductible receipts.
- Rubber bands for shoes.
- Donation bins.
- Pallet jack.
- Gaylords for product types such as Books, Shoes, Linens, Miscellaneous, Electronics, and Cloth.

The donor-experience process includes:

- Greet the donor quickly.
- Have a donation bin ready.
- Ask whether the donation includes hazardous materials.
- Help the donor without reaching into the vehicle without permission.
- Have the donor verify the correct items were donated.
- Offer a tax-deductible receipt.
- Do not fill out the receipt because donors assess their own value.
- Thank the donor.

The receiving process includes:

- Wear gloves when receiving donations.
- Use the daily donor log.
- Record one donor as one tally in the correct hourly time slot.
- Use bins to reduce trips to the vehicle.
- Bring all donations into the building.
- Empty full donation bins into the appropriate Gaylord.
- Do not overfill Gaylords.
- Do not let donations touch the ground.
- Do not throw anything away without leadership approval.
- Ask leadership about recalled items.

Design implication: an intake solution should fit into a fast, glove-on, back-door workflow. It should work with hourly donor counts, bins, receipts, and Gaylord/container labels. It cannot depend on a donation attendant typing long item descriptions while cars wait.

Source:

- Goodwill AZ Retail Donation Center procedures: https://learning.goodwillaz.org/wp-content/uploads/2025/02/RDC-Procedures-PPM_V1_2.6.25.pdf

### 3. Initial sort into Gaylords and broad categories

The same donation-center procedure says donations are sorted by product type. Gaylords are labeled with an RDC number, the date the Gaylord started being used, and category codes:

- B: Books.
- S: Shoes.
- C: Cloth.
- M: Miscellaneous.
- L: Linens.
- E: Electrical.

The procedure says to sort using the 80/20 rule, keep gloves on, avoid overfilling Gaylords, and rubber-band each pair of shoes together.

Design implication: the first realistic categorization layer is commodity-level, not SKU-level. A prototype could preserve this structure by predicting category mix per donation or per Gaylord rather than trying to build a perfect inventory list at the curb.

Source:

- Goodwill AZ Retail Donation Center procedures: https://learning.goodwillaz.org/wp-content/uploads/2025/02/RDC-Procedures-PPM_V1_2.6.25.pdf

### 4. Product-on-hand reporting and transportation

The Goodwill AZ procedure includes a Product-On-Hand report:

- At 4 PM each day, Retail Donation Center attendants count the number of products and empty Gaylords needed.
- They email the information to RDC managers and the Transportation department.
- RDC managers review the emails and arrange priority pickups.
- RDC managers create a priority pickup list for the next day.

Truck-loading guidance says:

- The driver must be present during loading/unloading.
- A box truck can hold up to 12 spots or 24 full Gaylords.
- Gaylords can be stacked up to two high.
- Loose furniture must be secured properly.

Design implication: there is likely a lightweight, semi-manual logistics planning layer already based on daily counts, emails, manager review, truck capacity, and priority pickup lists. A useful hackathon solution could convert this into a shared dashboard, predictive pickup recommendation, or route-priority tool while still producing the same manager-facing pickup list.

Source:

- Goodwill AZ Retail Donation Center procedures: https://learning.goodwillaz.org/wp-content/uploads/2025/02/RDC-Procedures-PPM_V1_2.6.25.pdf

### 5. Store/backroom production

Public Goodwill job descriptions and training material show that production workers process donations after intake.

Common tasks include:

- Inspect donations and raw material for quality.
- Decide marketability.
- Sort raw material into store-use, salvage, or trash.
- Categorize by type.
- Hang textiles.
- Size clothing.
- Price and tag items.
- Prepare merchandise for placement on the retail sales floor.
- Meet productivity standards.
- Follow a color rotation system.
- Test plug-in or battery-powered items when applicable.
- Research higher-value items using the internet or company tools.
- Route some products to e-commerce or salvage.

The public Goodwill of Central and Coastal Virginia production associate job posting specifically lists inspecting raw donations, sorting raw material for store use/salvage/trash, tagging according to Goodwill's rotation system, and hanging goods for sales-floor placement.

Design implication: the key production decision is not only "what is this item?" It is "what disposition should this item receive?" The decision classes are likely: sales floor, e-commerce, outlet/clearance, salvage/recycling, trash, repair/upcycle, partner donation, or special handling.

Sources:

- Goodwill of Central and Coastal Virginia retail production associate posting: https://goodwillvirginia.org/job/retail-production-full-time-3/
- Goodwill AZ retail sales associate overview: https://learning.goodwillaz.org/wp-content/uploads/2025/01/RetailSalesAssociateOverviewGuide_V1_03.7.25.pdf

### 6. Pricing, tags, and color rotation

The Goodwill AZ Retail Sales Associate overview gives a clear example of sales-floor rotation:

- Items are priced using established guidelines and market value.
- Six color tags are used: blue, purple, pink, green, yellow, and orange.
- A specific color is produced in week one and remains on the sales floor for five weeks.
- On the fifth week, that color tag goes on sale for 50 percent off.
- On Thursday, the same color tag goes on sale for $2.
- If the item still does not sell, it is pulled in week six and sent to the Retail Operations Center.
- Floor work includes pulling, sizing, facing, colorizing, organizing, dusting, and cleaning.
- Pulls are determined by color of the week.
- Re-tagging means re-printing a price tag for an item without a tag; all items must have a proper tag before leaving the store.

GGW's public return/pricing policy says merchandise without the colored plastic string and/or pricing sticker intact cannot be sold and must be reprocessed and returned to the sales floor in the next cart. GGW also says it will not evaluate the price of merchandise on request.

Design implication: price tags, color rotation, reprocessing, and pull schedules are existing "state machines" for inventory aging. A solution can use color/date/tag metadata to estimate sell-through, stale inventory, redistribution needs, or downstream recycling volume.

Sources:

- Goodwill AZ retail sales associate overview: https://learning.goodwillaz.org/wp-content/uploads/2025/01/RetailSalesAssociateOverviewGuide_V1_03.7.25.pdf
- GGW return and pricing policy: https://mail.donations.dcgoodwill.org/shopping2/shopping-faqs/return-pricing-policy/

### 7. Retail sale and POS

At the store register, sales are handled through a point-of-sale system. GGW's employee handbook retention schedule confirms that GGW stores retain:

- Daily register report and detail for 90 days.
- Credit card signatures in the POS system for 1 year.
- Sales data stored in the POS system for 4 years.
- Records of transfers of goods among stores for 3 months.
- Donation tracking/productivity tracking forms for 6 months.

GGW's public Rewards Club page indicates customer-facing retail data infrastructure:

- Rewards members receive weekly category/color sale information.
- Customers earn reward points with purchases.
- Rewards points reset monthly.
- Members receive shopping news/events.
- GGW links online shopping to eBay, Amazon, and ShopGoodwill.com.

Design implication: GGW likely has POS sales history, category/color promotion history, and loyalty/customer data that can support sell-through forecasting. It may have only short retention for transfer and donation/productivity forms, so any prototype should not assume long historical availability for every operational signal.

Sources:

- GGW employee handbook: https://dcgoodwill.org/wp-content/uploads/2023/08/GW-Handbook-FNL-DGR_230828.pdf
- GGW rewards club: https://mail.donations.dcgoodwill.org/shopping/rewards-club/

### 8. E-commerce triage and online resale

Goodwill uses e-commerce to monetize high-value, unique, collectible, or otherwise online-suitable items. Goodwill Industries International links to ShopGoodwill.com and GoodwillBooks.com. It describes ShopGoodwill as offering hundreds of thousands of unique items including art, books, vinyl records, clothing, home decor, jewelry, musical instruments, sports, toys, and more.

Goodwill of Central Iowa reported a 28,000-square-foot e-commerce expansion focused on sorting, posting, and shipping items sold on ShopGoodwill.com. The expansion includes moveable shelving, workstations, an automated book sorter, a garment conveyor system, and a custom cardboard box machine. The same report says more than 110 Goodwill organizations list and sell on ShopGoodwill.com.

GGW's 2023 annual report says GGW e-commerce completed 86,699 transactions and sold 119,908 items. GGW's contact page lists "Online Store: Shop.DCgoodwill.org" and an e-commerce director. GGW's handbook refers to Cryden Center team members in "Ecommerce, Production, Shop Goodwill and Transportation."

Public Goodwill e-commerce job descriptions show e-commerce work includes:

- Sorting, evaluating, and identifying the value of donated items.
- Researching specialty items.
- Photographing items accurately.
- Listing/cataloging items.
- Communicating with customers.
- Testing jewelry, gems, or precious metals when relevant.
- Packing and shipping items.

Design implication: e-commerce is a separate value-maximization channel with its own workflow, photography/listing burden, customer-service burden, storage constraints, and shipping constraints. A routing tool should recommend e-commerce only when expected margin exceeds processing and shipping cost.

Sources:

- Goodwill Industries International annual report page / online shop links: https://www.goodwill.org/annual-report/
- Goodwill of Central Iowa e-commerce expansion: https://www.dmgoodwill.org/blog/shop-goodwill-expansion/
- GGW 2023 annual report: https://dcgoodwill.org/wp-content/uploads/2024/06/2023_annual_report_ONLINE.pdf
- GGW contact page: https://mail.donations.dcgoodwill.org/contact/
- Goodwill Western and Northern Connecticut e-commerce jobs page: https://www.gwct.org/ecommerce-jobs

### 9. Outlet, clearance, salvage, recycling, and disposal

Goodwill's after-retail infrastructure includes:

- Sales floor.
- E-commerce.
- Outlet/clearance.
- Salvage buyers.
- Textile salvage.
- Book recycling.
- Computer/electronics recycling.
- Plastic film recycling.
- Paper, glass, and rigid plastic recycling.
- Trash/disposal for unsellable or unsafe materials.

GGW's green initiatives page lists:

- Dell Reconnect computer recycling.
- Book salvage operations.
- Textile salvage operations.
- Environmentally friendly services/products.

GGW describes excess clothing donations that will not sell in stores as being baled and sold as textile salvage to salvage companies. A GGW/Trex press release says the public can bring clean, dry plastic film to participating Goodwill retail stores for recycling, including plastic bags, e-commerce mailers, bubble wrap, air cushions, and dry-cleaning bags.

Goodwill Industries International's sustainability page says Goodwill is working on fiber-content data and pathways for unwearable post-retail textiles to become raw material for textile recycling. Goodwill's public pilot page also lists active pilots for advanced sorting/grading, end-of-use textiles, reuse/sortation, AI dynamic pricing, AI vision and automation processing, AI donation-sorting and pricing assistants, and shoe recognition/sorting.

Design implication: circularity solutions should include downstream disposition and partner capacity, not just in-store resale. The highest-leverage use cases include separating rewearable textiles from non-rewearable textiles, routing electronics to data-safe recycling, separating plastic film, and routing books to resale versus book salvage.

Sources:

- GGW green initiatives: https://mail.donations.dcgoodwill.org/community2/green-initiatives/
- GGW/Trex plastic film recycling press release: https://dcgoodwill.org/wp-content/uploads/2022/09/Goodwill-to-Recycle-Plastics-220914FNL.pdf
- Goodwill Industries International sustainability page: https://www.goodwill.org/your-impact/sustainability/
- Goodwill Exchange pilots: https://exchange.goodwill.org/pilots-and-collaborations-2

## Digital Infrastructure and Employee-Facing Systems

### There is no single public "Goodwill inventory system"

The public record points to a decentralized stack. Goodwill organizations can use different donated-goods retail systems, POS systems, production tools, donor kiosks, analytics dashboards, barcode printers, scales, loyalty systems, e-commerce tools, HR systems, donor databases, and workforce-development databases.

This matters because a hackathon solution should be integration-friendly, not a replacement for every local tool. It should export CSVs, support manual uploads, expose APIs where possible, and accept low-tech inputs such as daily donor logs or emailed POH counts.

### POS and donated-goods retail platforms

Several vendors publicly market Goodwill-specific or donated-goods retail systems. These sources do not prove GGW's exact vendor, but they reveal the shape of employee-facing workflows.

Solutions DGR:

- Built for secondhand/donated goods retail.
- Includes Point of Sale, Production, Data Reporting and Analytics, and Donation Data Management.
- POS supports color rotations, discounts, Round Up, loss prevention, and reporting.
- Production supports pricing donations faster, barcoding, and tracking revenue by processor and store.
- Reporting gives real-time dashboards and custom reports.
- Donation Data Management lets donors manage donations electronically and lets organizations trace donor value over time.
- Feature list includes sales-floor rotation tracking, category drill-down SKU selection, gift cards, loyalty data export, scales, one-click data capture, mobile processing, fast barcode printing, donated-goods inventory management, donation attendant metrics, donor info capture, donor-facing donation app, real-time reporting, KPI dashboards, sales detail transactions, and end-of-day deposit/reconciliation.

Celerant Stratus Enterprise:

- Partnered with the Goodwill National Cooperative Purchasing Program as a recommended POS provider.
- Offers POS and donation management for Goodwill.
- Supports donations, production, sales/returns, loss prevention, customers, incentives, email marketing, and reporting.
- Has an offline/Always On POS mode.
- Production workflow supports product intake, inspection, categorization, sorting, tagging, pricing, inventory, store transfers, color weeks, and production-specific reports.
- Donor/customer features include donation drives, incentives, a secure website for itemizing and printing donations for tax purposes, email marketing, and HubSpot integration.

iVend Retail for Goodwill:

- Lists modules for POS, Mobile POS, Production, Customer Loyalty, Donations Management, Color Rotation Management, and Reporting and Analytics.
- Describes a centralized database with real-time reports/dashboards.
- Describes moving stock from containers to store and scanning donations into the retail management system.
- Supports color tagging, barcoding, product label/tag printing, unsold inventory management, and product categories.

POSDATA:

- Provides Goodwill inventory/POS hardware and implementation support.
- Describes barcode labeling of donated items and assets.
- Describes tracking products from logging to sale, shelf age, theft prevention, collection-bin asset tracking, inventory process improvements, and printer setups.

Design implication: employee-facing digital infrastructure may already have barcodes, category selection, production metrics, processor metrics, POS data, loyalty data, and donor kiosks in some regions. A prototype should demonstrate compatibility with these concepts: barcode/QR IDs, color rotation, category codes, store IDs, processor IDs, donor IDs, container IDs, disposition codes, and sales outcomes.

Sources:

- Solutions DGR: https://solutionsitw.com/solutions-dgr/
- Solutions DGR donation data management: https://solutionsitw.com/solutions-dgr/donation-data-management/
- Solutions Good Donations app: https://solutionsitw.com/apps/good-donations/
- Celerant Goodwill POS: https://www.celerant.com/press/celerant-offers-point-of-sale-to-goodwill-stores/
- iVend Retail for Goodwill: https://ivend.com/ivend-retail-for-goodwill/
- POSDATA Goodwill: https://www.posdata.com/aidc/goodwill

### Donor receipt and donation tracking systems

Donation receipts are constrained by tax rules and Goodwill policy. Public Goodwill process documents repeatedly state that employees should not value donations; donors assess fair market value themselves.

Some Goodwills use computerized donor kiosks or donation trackers. Goodwill Industries of Southern New Jersey and Philadelphia describes a donation tracker where donors enter contact information at a kiosk, retrieve donation receipts, and track giving history. Solutions DGR's Donation Data Management product similarly says donors can manage drop-offs, receive printed receipts, and view histories through web/mobile tools.

Solutions Good Donations describes a donor-facing mobile app workflow:

- Donor downloads app.
- Donor creates account and chooses home Goodwill by postal code.
- Donor enters profile information.
- Donor creates a donation using customizable categories.
- Donor scans a QR code at an attended or unattended donation center to validate the donation.
- Donor answers a survey.
- Donation information is transmitted nightly or in real time for Donation Data Management clients.

Design implication: a donor-facing hackathon app should not claim tax values. It can classify item category/condition, warn about unacceptable items, suggest local alternatives, generate a self-itemized receipt draft, and capture consented donor/category data for Goodwill.

Sources:

- Goodwill NJ/Philadelphia Donation Tracker: https://goodwillnj.org/donation-tracker/
- Solutions Good Donations app: https://solutionsitw.com/apps/good-donations/
- Goodwill AZ Retail Donation Center procedures: https://learning.goodwillaz.org/wp-content/uploads/2025/02/RDC-Procedures-PPM_V1_2.6.25.pdf

### GGW internal data systems named publicly

GGW's employee handbook publicly names several record systems and retention periods:

- POS system stores sales data for 4 years.
- Daily register reports and details are retained for 90 days.
- Credit card signatures in the POS system are retained for 1 year.
- Transfer records among stores are retained for 3 months.
- Donation tracking/productivity tracking forms are retained for 6 months.
- Workforce Development records are kept in CaseWorthy, going back to 2012 and retained permanently going forward.
- Development donor database records are kept in Raiser’s Edge and retained permanently.

The handbook also gives operating controls relevant to donated goods:

- Team members may not remove donated items from the donation area, salvage, or trash for personal reasons.
- Team members may not shop donated goods until items have been properly received, processed, priced, ticketed, and placed on the sales floor.
- Cryden Center employees in Ecommerce, Production, Shop Goodwill, and Transportation are not permitted to shop or make purchases from the warehouse.
- GGW performs random bag checks and locker inspections.

Design implication: GGW has compliance controls around chain of custody and employee purchasing. A solution that adds item or container tracking can support loss prevention and auditability, but it must not create an extra burden that slows production.

Source:

- GGW employee handbook: https://dcgoodwill.org/wp-content/uploads/2023/08/GW-Handbook-FNL-DGR_230828.pdf

## Likely Data Model Behind the Current Workflow

The following is an inferred data model based on public processes and vendor platforms:

- Location: store, donation center, warehouse, e-commerce center, sustainability center, outlet, partner.
- Donation event: date/time, location, donor count, optional donor ID, receipt ID, source channel, drive/pickup/drop-off.
- Donor: optional contact profile, consent status, donation history, communication preferences.
- Container: bin, cart, Gaylord, pallet, tote, hamper, truck spot.
- Container label: location/RDC number, date opened, category code, status, fullness, destination.
- Item category: cloth, shoes, books, linens, electrical/electronics, miscellaneous, furniture, jewelry, media, housewares, toys, plastic film, glass, rigid plastic, paper.
- Condition grade: sellable, high-value, repairable, recyclable, salvage, reject/trash, hazardous/recalled.
- Disposition: sales floor, e-commerce, outlet/ROC, store transfer, salvage buyer, Dell/electronics recycling, Trex/plastic film recycling, book salvage, textile salvage, trash, community partner.
- Production record: processor/team member, station, category, price, tag color, tag date, barcode/QR, quantity, productivity count.
- Sales record: POS transaction, category/SKU, tag/barcode, price, discount/color week, store, timestamp, payment type.
- E-commerce record: item ID, photos, listing title/description, platform, category, auction/fixed price, shipping cost, sale price, return/refund, customer contact.
- Transportation record: POH count, empty Gaylords needed, pickup priority, truck capacity, route, driver, pickup timestamp.
- Downstream record: salvage bundle, weight, buyer/partner, material type, price/agreement, shipped date.

The missing link is often the early handoff from donation event to container to item. A hackathon solution can create value by making this link lightweight enough to be used.

## Operational Pain Points Exposed by Existing Infrastructure

### Donor guidance is broad and static

Public websites list general accepted/not-accepted categories, but they usually do not expose local real-time demand, storage constraints, staffing constraints, or downstream partner capacity. Donors often arrive with mixed goods, oversized items, damaged goods, or hazardous/recalled items, shifting the burden to donation attendants.

Potential refinement: donor-facing pre-check that uses location, category, item condition, current capacity, and alternative local recycling/disposal resources.

### Intake data is too coarse for forecasting category volume

The Goodwill AZ procedure records one donor tally per hour, not each item. Category information appears when items are sorted into Gaylords, but this may be manually labeled rather than digitally captured.

Potential refinement: category-level estimates by donation event, photo-assisted category mix, QR labels for Gaylords, and simple mobile "container opened/full/picked up" events.

### Transportation planning is manager-mediated and email-heavy

The Product-On-Hand workflow relies on 4 PM counts, emails to managers/Transportation, manager review, and next-day priority pickup lists.

Potential refinement: a dashboard that ingests POH counts, predicts next-day overflow risk, suggests pickups, and exports an email/list matching existing practice.

### Production decisions depend on local expertise

Employees decide condition, price, route, and sale channel based on guidelines, market value, category, and experience. E-commerce candidates require research, photography, descriptions, storage, customer service, and shipping.

Potential refinement: an assistant that suggests price band, sales channel, and route with explanations, while preserving employee override.

### Existing digital systems likely start too late

POS and DGR systems capture value once items are tagged, listed, or sold. That is powerful for sell-through and pricing analytics, but weak for donation-quality prediction because unsuitable donations may leave the system as salvage/trash with less detail.

Potential refinement: bridge data from donation-event/container-level intake to production and downstream outcomes.

### Recycling and salvage need material-level routing

GGW already has multiple recycling streams. Textile circularity pilots show Goodwill wants better sortation of post-retail textiles and non-rewearable material.

Potential refinement: material-classification and partner-routing data that records not just "trash" but "textile salvage," "fiber-to-fiber candidate," "plastic film," "electronics/Dell," "book salvage," or "glass."

## Hackathon Solution Design Principles

1. Reuse Goodwill's current labels and categories.

Use existing concepts like donation center, donor log, receipt, bin, Gaylord, category codes, tag color, POH count, pickup list, production station, POS category, e-commerce route, outlet, salvage, and recycling partner.

2. Capture data at the least disruptive point.

Donation attendants should not type detailed forms at the curb. Better capture points are donor self-report before arrival, QR scan at drop-off, quick category buttons, container labels, photos at production stations, and automatic import from POS/e-commerce exports.

3. Optimize at category/container level first.

The first useful forecasting model can predict "cloth, shoes, books, electronics, miscellaneous by location/day/hour" rather than every SKU.

4. Preserve employee judgment.

Donation quality, pricing, authenticity, damage, safety, and e-commerce suitability are hard edge cases. The tool should recommend and explain, not silently decide.

5. Support local configurability.

Accepted items, rejected items, pickup availability, tag rotation, recycling partners, store capacity, staffing patterns, and sales channels vary by Goodwill region.

6. Add auditability where Goodwill already has controls.

Chain-of-custody events for high-value or e-commerce-routed items can support loss prevention and employee trust.

7. Use public/open data where possible.

Forecasting can start with open weather data, holidays, college move-out calendars, local events, census/ACS neighborhood data, transit/accessibility data, and historical donation/POS data if Goodwill provides it.

## Concrete Prototype Ideas That Fit Existing Infrastructure

### Donor Pre-Check and Smart Receipt Draft

Inputs:

- Donor location/ZIP.
- Intended drop-off location.
- Item category and photo.
- Condition questions.
- Current local needs/capacity.
- GGW accepted/not-accepted policy.

Outputs:

- "Bring this to location X" guidance.
- "Do not bring this; use alternate disposal/recycling partner Y" guidance.
- Donation category summary for the donor's receipt records, without assigning tax value.
- Optional QR code to validate drop-off and transfer category data to Goodwill.

Existing infrastructure reused:

- Goodwill location pages.
- Donation guidelines.
- Receipt process.
- Donation kiosk/app concepts.
- Category codes.

### Gaylord QR and Product-On-Hand Dashboard

Inputs:

- QR-coded Gaylord/container labels.
- Category code.
- Date opened.
- Fullness estimate.
- Location.
- Empty Gaylords needed.
- Daily donor counts.

Outputs:

- 4 PM POH report.
- Next-day priority pickup list.
- Truck capacity warning.
- Overflow prediction.
- Transportation email/export.

Existing infrastructure reused:

- Gaylords.
- Category labels.
- POH workflow.
- Manager/Transportation review.
- Box truck capacity.

### Production Routing Assistant

Inputs:

- Item photo.
- Category.
- Condition.
- Brand/keyword if visible.
- Store sell-through by category/color.
- E-commerce historical sale range.
- Recycling/salvage rules.

Outputs:

- Recommended route: sales floor, e-commerce, outlet, salvage, recycling, trash, special handling.
- Suggested price band and confidence.
- Reasoning: demand, condition, shipping burden, category velocity.
- Employee override field.

Existing infrastructure reused:

- Production stations.
- POS category and color rotation data.
- E-commerce workflow.
- Recycling/salvage channels.

### Donation Forecasting Model

Inputs:

- Historical donor counts by hour/location.
- POH counts by category.
- POS sales by category/color/store.
- E-commerce category sales.
- Weather.
- Local events.
- University move-in/move-out dates.
- Holidays and tax season.
- Marketing campaigns/donation drives.

Outputs:

- Expected donation volume by day/hour/location.
- Expected category mix.
- Staffing recommendation.
- Gaylord/container needs.
- Transportation pickup priority.
- Storage overflow risk.

Existing infrastructure reused:

- Donor logs.
- POH reports.
- POS/e-commerce history.
- Transportation schedules.

## Questions to Validate with Goodwill of Greater Washington

The following questions would determine the exact local digital stack and prevent the prototype from being built on wrong assumptions:

1. What POS/DGR system does GGW use in stores?
2. Does GGW use Solutions DGR, Celerant, iVend, NCR, another POS, or a custom stack?
3. Are donated goods item-level barcoded before sale, or only category/price/color tagged?
4. What fields appear on a production tag: store, date, category, price, color, processor, barcode/QR, tag number?
5. Are donation events entered digitally, on paper, in a kiosk, or only counted manually?
6. Are donor receipts paper, digital, kiosk-based, app-based, or mixed?
7. What category codes does GGW use at intake and production?
8. Does GGW track Gaylords/totes/pallets digitally?
9. What is the current Product-On-Hand process in GGW: paper, spreadsheet, email, POS/DGR module, or WMS?
10. What data is available historically for donations by location/day/hour/category?
11. What data is available historically for sales by category/color/store/date?
12. What e-commerce platforms does GGW currently use: ShopGoodwill, eBay, Amazon, Shop.DCgoodwill.org, others?
13. What criteria send an item to e-commerce instead of sales floor?
14. What criteria send an item to salvage/recycling/trash?
15. What downstream partners handle textiles, books, electronics, plastic film, glass, paper, and rigid plastics?
16. What reports do store managers and transportation managers actually review daily?
17. What is the biggest bottleneck: donor education, intake, sorting labor, pricing, storage, transportation, e-commerce listing, outlet capacity, or recycling/salvage partner capacity?
18. What is the least disruptive device/UI for employees: phone, tablet, barcode scanner, POS terminal, printed QR labels, shared dashboard, or email report?

## Contacting Goodwill for Accurate Local Digital Infrastructure

The fastest way to get the exact local picture is to ask Goodwill of Greater Washington for a short operational discovery call, not a broad "tell us about Goodwill" meeting.

Public GGW contacts:

- Main office: Goodwill of Greater Washington, 1140 3rd Street NE, Suite 350, Washington, DC 20002.
- Main phone: (202) 636-4225.
- Toll-free: 1-888-817-4323.
- Donated Goods & Retail: Jasmin Mujkic, Vice President, Donated Goods Retail, (202) 715-2635.
- Online Store / E-commerce: Matt Peterson, Director, E-commerce, (240) 492-2122.
- Warehouse and Transportation: Rick Sarai, Director, Warehouse and Transportation, (202) 715-2609.
- Public & Media Inquiries: Brendan Hurley, Vice President, Marketing, (202) 715-2605.
- Contact page: https://mail.donations.dcgoodwill.org/contact/

Recommended outreach:

1. Lead with the hackathon context: "George Hacks / Reboot the Earth Track 3 asks teams to improve Goodwill of Greater Washington donation systems by reusing existing infrastructure."
2. Ask for a 15-minute call or in-person mentor conversation with Donated Goods & Retail, E-commerce, or Warehouse/Transportation.
3. Ask for process validation, not confidential access: "Can you confirm the current flow from donation receipt to sorting, production, e-commerce, store sale, outlet, salvage, or recycling?"
4. Ask for screenshots only if they are allowed: "If there is a non-confidential training screenshot, demo environment, or redacted view of the POS/production/donation UI, could the team see it to avoid designing against the wrong workflow?"
5. Offer a narrow list of fields to validate: tag fields, category codes, donation-log fields, POH report fields, disposition codes, e-commerce handoff fields.
6. Ask whether mock data can be used if real data cannot be shared.
7. Ask whether the prototype should output CSV, email, dashboard, QR labels, or another format to fit current systems.

Short email/script:

> Hi, the George Hacks / Reboot the Earth Goodwill track asks teams to improve donation collection, sorting, and routing while reusing Goodwill of Greater Washington's existing infrastructure. The team is building around current workflows rather than replacing them. Could we get 15 minutes with someone from Donated Goods & Retail, E-commerce, or Warehouse/Transportation to validate the actual local flow and the systems employees use? The main things to confirm are donation intake fields, tag/category fields, Product-On-Hand reporting, e-commerce routing, and salvage/recycling disposition codes. Redacted screenshots, a demo UI, or even a verbal walkthrough would be enough.

Best ask during the hackathon:

- "What does an employee actually see when they process and price an item?"
- "What data exists before an item is priced?"
- "What data disappears because it is still paper/email/manual?"
- "What export/import format would make a prototype plausible for GGW?"

