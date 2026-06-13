# LSSD Demo Research

Compiled: 2026-04-18

This file consolidates quick research for the Goodwill of Greater Washington hackathon demo. When a source is specific to Goodwill of Greater Washington, it is labeled **GGW-confirmed**. When a source comes from another Goodwill region, a vendor dashboard, or a general UI library, it is labeled **generalizable reference** and should not be presented as GGW internal policy.

## Executive Takeaways

- GGW publicly confirms retail stores, e-commerce, salvage partners, Dell electronics recycling, Trex plastic film recycling, paper/cardboard recycling, glass processing, rigid plastics recycling, and a Sustainability Center.
- GGW does not publicly expose its exact internal tag barcode schema, exact weekly color rotation order, textile salvage buyer names, book salvage buyer names, or channel-level pricing economics.
- The demo should say "Goodwill-style color rotation metadata" unless a mentor confirms the actual GGW rotation.
- The manager dashboard should look closer to an ERP/Grafana operations board than a marketing analytics dashboard: compact KPI tiles, dense tables, bar charts, route/status breakdowns, exception callouts, and pickup priority queues.
- shadcn/ui + Tailwind + Recharts can support the demo using `Card`, `Badge`, `Table`, `Progress`, `ChartContainer`, `Dialog`, `Select`, `Slider`, `Popover`, `Calendar`, and TanStack Table sorting.

## Research 1: Goodwill Tag Visual Reference

### What Is GGW-Confirmed

- GGW says merchandise without the colored plastic string and/or pricing sticker intact cannot be sold; those items are reprocessed and returned to the sales floor. Source: [GGW Return & Pricing Policies](https://mail.donations.dcgoodwill.org/shopping2/shopping-faqs/return-pricing-policy/).
- GGW Rewards Club references "color of the week sale items," but the public page does not publish the color sequence or complete rotation calendar. Source: [GGW Rewards Club](https://mail.donations.dcgoodwill.org/shopping/rewards-club/).
- GGW public pages do not appear to publish a barcode/QR payload spec for price tags.

### Generalizable Goodwill Tag Appearance

Public visual references and employee descriptions suggest a Goodwill retail price tag is usually a small printed hang tag or adhesive sticker. It commonly shows:

- Price in large type.
- Color code or colored tag/sticker area.
- Store or region identifier.
- Production/print date or internal date code.
- Category and sometimes size.
- A unique tag number.
- A barcode or QR code used by POS and/or staff lookup.

Useful visual references:

- [Freedom Distribution "GW Direct Tag"](https://www.freedom-distribution.com/product/gw-direct-tag/) - supplier proxy for a 1.5 x 2.75 inch white Goodwill-style direct tag.
- [Freedom Distribution "Plain White Tag GOODWILL"](https://www.freedom-distribution.com/product/plain-white-tag-goodwill/) - supplier proxy for a small 1.2 x 1.1 inch Goodwill-branded label.
- [Reddit: Goodwill tagging system](https://www.reddit.com/r/goodwill/comments/1jyjxuy/) - employee-style description of visible fields: color code, store name, production date, category, size, price, QR code, and tag number. Treat as anecdotal, not official.
- [Goodwill SoCal SOP binder](https://fliphtml5.com/GoodwillSoCal/vynx/Goodwill_SoCal_SOP_Binder/) - broader Goodwill operating reference that mentions placing a price sticker with a barcode on furniture tags.

### Six Color Tags And Rotation

The demo's six colors are credible as a Goodwill-style system:

```text
blue
purple
pink
green
yellow
orange
```

Support:

- A Goodwill Arizona retail training guide identifies a six-color system using blue, purple, pink, green, yellow, and orange and describes a six-week lifecycle where newer items move through discount and pull stages. Source: [Goodwill AZ Retail Sales Associate Overview Guide](https://learning.goodwillaz.org/wp-content/uploads/2025/01/RetailSalesAssociateOverviewGuide_V1_03.7.25.pdf).
- Other Goodwill regions publish different rotations. For example, Goodwill Southern California's public SOP excerpt shows a 2025 rotation using blue, green, purple, yellow, red, and gray. Source: [Goodwill SoCal SOP binder](https://fliphtml5.com/GoodwillSoCal/vynx/Goodwill_SoCal_SOP_Binder/).
- GGW confirms "color of the week" discounts but does not publish a sequence on the public page found. Source: [GGW Rewards Club](https://mail.donations.dcgoodwill.org/shopping/rewards-club/).

Implementation recommendation:

```ts
const TAG_COLORS = ["blue", "purple", "pink", "green", "yellow", "orange"] as const;
const color = TAG_COLORS[weekNumber % TAG_COLORS.length];
const markdownDate = addDays(productionDate, 28);
const pullDate = addDays(productionDate, 35);
```

Label this in the pitch as a "Goodwill-style six-color rotation based on public Goodwill process examples," not as a confirmed GGW internal schedule.

### Barcode / QR Format

No public Goodwill barcode standard was found. The safest demo payload is an internal demo identifier that looks operational but does not claim to match GGW POS internals:

```text
LSSD|TAG-0007|GGW-DC-01|C|BLUE|2026-04-18|34.99|ECOM
```

For visual accuracy:

- Use a linear barcode for a classic price-sticker feel.
- Use a QR code if the UI emphasizes staff lookup, tag audit, or "who processed this item and when."
- Include human-readable fields beside the code: tag id, category, date, route, and price.

### Gaylord / Container Labels

GGW-specific Gaylord label photos were not found. Goodwill Arizona receiving documentation is a strong generalizable proxy:

- Gaylord labels use color-coded paper/signage by processing state.
- The donation attendant writes the store number and product/category letter.
- Example category letters include C = Cloth, B = Books, L = Linens, E = Electrical, S = Shoes, M = Miscellaneous, Mag = Magazines, CB = Cardboard, PB = Plastic bags.
- Label placement instruction: tape to the 45 inch side, remove older labels, and keep labels facing out during trailer loading. Source: [Goodwill AZ DA Quick Reference Guide](https://learning.goodwillaz.org/wp-content/uploads/RetailOnboarding/Frontline/DA/QuickReferenceGuideDA.pdf).

Useful photo references:

- [Flickr tag: goodwillgaylord](https://www.flickr.com/photos/tags/goodwillgaylord/) - public Goodwill Northern Michigan Gaylord photos.
- [Goodwill Northern Michigan Gaylord page](https://www.goodwillnmi.org/goodwill-gaylord) - broader Goodwill Gaylord/container context.

## Research 2: Operations Dashboard Design Patterns

The dashboard should feel operational and dense: compact metrics, live queues, exception colors, status tables, and route/category breakdowns. The strongest references are general logistics/retail systems rather than GGW-specific dashboards.

| Reference | Scope | Why It Helps | Borrow For LSSD |
|---|---|---|---|
| [Oracle Retail Home / Inventory Analyst Dashboard PDF](https://docs.oracle.com/en/industries/retail/retail-home/23.1.201.0/rhaug/F80092_03.pdf) | Retail inventory operations | Data-dense retail ops layout with inventory, stock counts, returns, and store recap tiles. | KPI tile grid, alert banners, drill-through tables, inventory status summary, top items side panel. |
| [Oracle Workforce Scheduling dashboard PDF](https://docs.oracle.com/cd/E12660_02/ows/acrobat/owsr503smug.pdf) | Retail staffing and scheduling | Good proxy for labor-aware store operations. | Forecast vs actual staffing, labor hours, department filters, refresh controls, daily/weekly comparisons. |
| [Peakboard Small Parts Picking Dashboard](https://templates.peakboard.com/Small-Parts-Picking-Dashboard/en) | Warehouse picking workload | Strong visual model for live warehouse queue and zone status. Screenshot: [Small-Parts-Picking.png](https://templates.peakboard.com/Small-Parts-Picking-Dashboard/Small-Parts-Picking.png). | Oversized operational numbers, progress bars, zone cards, queue totals, urgent status color. |
| [Zoho Inventory Bin Locations](https://www.zoho.com/us/inventory/bin-locations/) | Inventory/bin tracking | Best reference for bin/location hierarchy and item-by-bin tracking. Screenshots: [create bin](https://www.zoho.com/inventory/feature-page/bin-locations/create-bin-mobile-1x.png), [warehouse space](https://www.zoho.com/inventory/feature-page/bin-locations/warehouse-space-1x.png), [item tracking](https://www.zoho.com/inventory/feature-page/bin-locations/item-tracking-1x.png). | Gaylord location hierarchy, item count by container, move/transfer actions, scan-first workflow. |
| [DispatchTrack routing console](https://www.dispatchtrack.com/the-ai-powered-platform-for-smarter-delivery/) | Routing and delivery operations | Useful for pickup priority, route state, exceptions, and active routes. Screenshots: [route console 1](https://www.dispatchtrack.com/wp-content/uploads/2025/12/Screenshot-2025-02-18-at-8.58.43-AM-2.webp), [route console 2](https://www.dispatchtrack.com/wp-content/uploads/2025/12/Screenshot-2025-02-18-at-9.03.49-AM-2.webp), [route console 3](https://www.dispatchtrack.com/wp-content/uploads/2025/12/Screenshot-2025-02-18-at-9.00.38-AM-1.webp). | Pickup queue, route list, exception rail, status overlays, ETA/priority signals. |

Recommended LSSD dashboard layout:

- Top row: compact metric cards for processed today, open Gaylords, e-commerce candidates, salvage/recycling candidates, expected revenue, landfill diversion.
- Middle left: "Gaylord Fullness" table with location, category, fullness progress bar, age, status, pickup priority.
- Middle right: horizontal bar chart for route breakdown: sales floor, e-commerce, outlet, textile salvage, book salvage, electronics recycling, plastic film, glass, rigid plastic, paper, trash.
- Lower left: staffing recommendation card with current throughput, forecast, and suggested labor adjustment.
- Lower right: exceptions queue: unsafe electronics, missing tag, overfull Gaylord, stale Gaylord, manual override needed.
- Keep visuals dense: smaller type, clear borders, no marketing hero, no oversized whitespace.

## Research 3: shadcn/ui Component Assembly

Baseline stack:

```json
{
  "style": "new-york",
  "tailwind": {
    "baseColor": "zinc",
    "cssVariables": true
  }
}
```

Recommended components:

```bash
npx shadcn@latest add card badge button table progress select dialog slider dropdown-menu tooltip chart popover calendar input field
```

Add TanStack Table if sortable columns are needed:

```bash
npm install @tanstack/react-table
```

### Metric Card

Components: `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, optional `Badge`.

```tsx
<Card className="rounded-md border-border shadow-sm">
  <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
    <div className="space-y-1">
      <CardTitle className="text-sm font-medium">Items Processed</CardTitle>
      <CardDescription className="text-xs">Today</CardDescription>
    </div>
    <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
      +12%
    </Badge>
  </CardHeader>
  <CardContent className="space-y-1">
    <div className="text-2xl font-semibold tracking-tight">147</div>
    <p className="text-xs text-muted-foreground">18 above yesterday</p>
  </CardContent>
</Card>
```

Useful classes:

- `rounded-md border-border shadow-sm`
- `text-sm font-medium`
- `text-2xl font-semibold tracking-tight`
- `text-xs text-muted-foreground`
- `grid gap-3 sm:grid-cols-2 lg:grid-cols-6`

Sources: [shadcn Card](https://ui.shadcn.com/docs/components/card), [shadcn Badge](https://ui.shadcn.com/docs/components/base/badge).

### Status Table With Badges, Progress, Sorting

Components: `Table`, `Badge`, `Progress`, `Button`, `DropdownMenu`, TanStack Table.

```tsx
<div className="overflow-hidden rounded-md border">
  <Table>
    <TableHeader>
      <TableRow>
        <TableHead>
          <Button variant="ghost" size="sm" className="-ml-3 h-8">
            Gaylord
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        </TableHead>
        <TableHead>Status</TableHead>
        <TableHead className="w-[160px]">Fullness</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      <TableRow>
        <TableCell className="font-medium whitespace-nowrap">GL-014-C-001</TableCell>
        <TableCell>
          <Badge className="bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
            Pickup Soon
          </Badge>
        </TableCell>
        <TableCell>
          <div className="flex items-center gap-2">
            <Progress value={82} className="h-2" />
            <span className="w-9 text-right text-xs text-muted-foreground">82%</span>
          </div>
        </TableCell>
      </TableRow>
    </TableBody>
  </Table>
</div>
```

Useful classes:

- `overflow-hidden rounded-md border`
- `whitespace-nowrap`
- `w-[160px]`
- `flex items-center gap-2`
- `h-2`
- `text-right tabular-nums`

Sources: [shadcn Table](https://ui.shadcn.com/docs/components/table), [shadcn Data Table](https://ui.shadcn.com/docs/components/base/data-table), [shadcn Progress](https://ui.shadcn.com/docs/components/progress).

### Physical Price Tag Preview Card

Components: `Card`, `Badge`, custom barcode/QR rendering.

```tsx
<Card className="w-[320px] overflow-hidden rounded-md border border-dashed bg-white text-zinc-950 shadow-sm">
  <div className="h-4" style={{ backgroundColor: tagColorHex }} />
  <div className="border-b px-4 py-3">
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-normal text-zinc-500">
          Goodwill Style Tag
        </p>
        <p className="text-sm font-medium">GGW-DC-01 / Cloth</p>
      </div>
      <Badge variant="secondary" className="rounded-sm uppercase">
        Blue
      </Badge>
    </div>
  </div>
  <div className="grid gap-3 px-4 py-4">
    <div className="flex items-end justify-between">
      <div>
        <div className="text-xs text-zinc-500">Price</div>
        <div className="text-4xl font-semibold tracking-tight">$34.99</div>
      </div>
      <div className="text-right text-xs text-zinc-500">
        <div>TAG-0007</div>
        <div>2026-04-18</div>
      </div>
    </div>
    <div className="h-12 rounded-sm border bg-[repeating-linear-gradient(90deg,#111_0_2px,#fff_2px_4px,#111_4px_5px,#fff_5px_8px)]" />
    <p className="font-mono text-[11px] text-zinc-500">
      LSSD|TAG-0007|C|BLUE|34.99|ECOM
    </p>
  </div>
</Card>
```

Guidance:

- Keep the tag physically constrained: `w-[320px]`, `rounded-md`, `border-dashed`, `bg-white`.
- Use a colored top band for the tag color.
- Show price, category, production date, tag id, barcode payload, and route.
- Use "Goodwill Style Tag" if the exact GGW format is not confirmed.

### Horizontal Route Bar Chart

Components: shadcn `ChartContainer`, `ChartTooltip`, `ChartTooltipContent`, Recharts `BarChart`, `Bar`, `LabelList`.

```tsx
<ChartContainer config={chartConfig} className="min-h-[280px] w-full">
  <BarChart
    accessibilityLayer
    data={routeData}
    layout="vertical"
    margin={{ left: 8, right: 24 }}
  >
    <CartesianGrid horizontal={false} />
    <XAxis type="number" hide />
    <YAxis
      dataKey="label"
      type="category"
      tickLine={false}
      axisLine={false}
      width={112}
    />
    <ChartTooltip content={<ChartTooltipContent hideLabel />} />
    <Bar dataKey="items" fill="var(--color-items)" radius={4}>
      <LabelList dataKey="items" position="right" className="fill-muted-foreground" />
    </Bar>
  </BarChart>
</ChartContainer>
```

Useful classes and settings:

- `min-h-[280px] w-full`
- `layout="vertical"`
- `XAxis type="number" hide`
- `YAxis width={112}`
- `radius={4}`
- `LabelList position="right"`

Sources: [shadcn Chart](https://ui.shadcn.com/docs/components/chart), [shadcn Bar Charts](https://ui.shadcn.com/charts/bar), [Recharts BarChart API](https://recharts.github.io/en-US/api/BarChart/), [Recharts LabelList API](https://recharts.github.io/en-US/api/LabelList/).

### Form Dialog For New Records

Components: `Dialog`, `Field`, `Input`, `Select`, `Slider`, `Popover`, `Calendar`, `Button`.

```tsx
<Dialog>
  <DialogTrigger asChild>
    <Button>New Gaylord</Button>
  </DialogTrigger>
  <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
    <DialogHeader>
      <DialogTitle>Create Gaylord</DialogTitle>
      <DialogDescription>Register a new container for production tracking.</DialogDescription>
    </DialogHeader>

    <div className="grid gap-4 md:grid-cols-2">
      <Field>
        <FieldLabel>Category</FieldLabel>
        <Select>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Choose category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="C">Cloth</SelectItem>
            <SelectItem value="B">Books</SelectItem>
            <SelectItem value="L">Linens</SelectItem>
          </SelectContent>
        </Select>
      </Field>

      <Field>
        <FieldLabel>RDC Number</FieldLabel>
        <Input placeholder="014" />
      </Field>

      <Field className="md:col-span-2">
        <FieldLabel>Starting Fullness</FieldLabel>
        <Slider defaultValue={[15]} max={100} step={5} className="w-full" />
      </Field>
    </div>

    <DialogFooter>
      <Button variant="outline">Cancel</Button>
      <Button>Create</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

Sources: [shadcn Dialog](https://ui.shadcn.com/docs/components/dialog), [shadcn Field](https://ui.shadcn.com/docs/components/field), [shadcn Select](https://ui.shadcn.com/docs/components/base/select), [shadcn Slider](https://ui.shadcn.com/docs/components/slider), [shadcn Date Picker](https://ui.shadcn.com/docs/components/base/date-picker), [shadcn Calendar](https://ui.shadcn.com/docs/components/calendar), [shadcn Popover](https://ui.shadcn.com/docs/components/popover).

## Research 4: Goodwill E-Commerce And Recycling Channels

### Routing Model Summary

Use these route labels in the demo:

- Sales Floor
- E-Commerce Candidate
- Outlet / Salvage
- Textile Salvage
- Book Recycling / Book Salvage
- Dell Reconnect
- Trex Plastic Film Recycling
- Glass Recycling
- Rigid Plastic Recycling
- Paper/Cardboard Recycling
- Disposal / Special Handling

### GGW-Confirmed Channels

| Channel | GGW Evidence | Economics / Scale | Confidence |
|---|---|---|---|
| Retail stores | GGW 2024 annual report says it operated 22 retail stores and had 2,479,283 retail-store purchases. Source: [2024 annual report](https://dcgoodwill.org/wp-content/uploads/2025/08/2024_annual_report_250801-web.pdf). | Donated goods sales were $61,508,759 in 2024. Source: [2024 audit](https://dcgoodwill.org/wp-content/uploads/2025/06/GGW-AUD1224-Final-FS_250611.pdf). | High |
| E-commerce | GGW 2024 audit says donated goods are monetized through retail locations and its e-commerce site; Best Kept Buildings employs e-commerce staff for GGW retail operations. Source: [2024 audit](https://dcgoodwill.org/wp-content/uploads/2025/06/GGW-AUD1224-Final-FS_250611.pdf). | GGW 2023 annual report says e-commerce completed 86,699 transactions and sold 119,908 items in 2023. Source: [2023 annual report](https://dcgoodwill.org/wp-content/uploads/2024/06/2023_annual_report_ONLINE.pdf). | High |
| ShopGoodwill, eBay, Amazon | GGW Rewards Club page says shoppers can buy select items from Goodwill on eBay, Amazon, and ShopGoodwill.com. Source: [GGW Rewards Club](https://mail.donations.dcgoodwill.org/shopping/rewards-club/). GGW also has a ShopGoodwill storefront: [ShopGoodwill Washington](https://shopgoodwill.com/washington). | No public GGW split by platform found. | High on channel names, medium on economics |
| Salvage partners | GGW 2024 audit says donated goods that cannot be sold through retail operations are sold to salvage partners or disposed of. Source: [2024 audit](https://dcgoodwill.org/wp-content/uploads/2025/06/GGW-AUD1224-Final-FS_250611.pdf). | Partner names and per-pound/per-bale economics were not found publicly. | High on existence, low on buyer/pricing details |
| Dell Reconnect / electronics | GGW 2024 annual report says 352,648 pounds of computers and computer parts were recycled in partnership with Dell. Source: [2024 annual report](https://dcgoodwill.org/wp-content/uploads/2025/08/2024_annual_report_250801-web.pdf). Dell Reconnect accepts many used tech categories across participating Goodwill locations. Source: [Dell Reconnect](https://www.dell.com/en-us/lp/dt/dell-reconnect). | 327,000 pounds in 2023; 352,648 pounds in 2024. Sources: [2023 annual report](https://dcgoodwill.org/wp-content/uploads/2024/06/2023_annual_report_ONLINE.pdf), [2024 annual report](https://dcgoodwill.org/wp-content/uploads/2025/08/2024_annual_report_250801-web.pdf). | High |
| Trex plastic film | GGW, Goodwill of the Chesapeake, and Goodwill of Delaware/Delaware County announced a Trex partnership for clean, dry plastic film. Source: [GGW/Trex release](https://dcgoodwill.org/wp-content/uploads/2022/09/Goodwill-to-Recycle-Plastics-220914FNL.pdf). | 50,000 pounds in 2023; 67,400 pounds in 2024, equal to 5,850,994 bags in 2024. Sources: [2023 annual report](https://dcgoodwill.org/wp-content/uploads/2024/06/2023_annual_report_ONLINE.pdf), [2024 annual report](https://dcgoodwill.org/wp-content/uploads/2025/08/2024_annual_report_250801-web.pdf). | High |
| Paper/cardboard recycling | GGW 2024 annual report reports 132,000 pounds of paper recycled. WTOP says cardboard is baled and sent to Georgetown Paper Stock. Sources: [2024 annual report](https://dcgoodwill.org/wp-content/uploads/2025/08/2024_annual_report_250801-web.pdf), [WTOP](https://wtop.com/business-finance/2024/05/goodwill-of-greater-washington-pulverizes-glass-and-recycling-bags-computers-and-cardboard/). | 132,000 pounds paper in 2024. | High |
| Glass recycling | GGW 2024 annual report reports 40,000 pounds of glass recycled. WTOP says GGW pulverizes glass into sand/gravel, with some sold to construction companies and landscapers. Sources: [2024 annual report](https://dcgoodwill.org/wp-content/uploads/2025/08/2024_annual_report_250801-web.pdf), [WTOP](https://wtop.com/business-finance/2024/05/goodwill-of-greater-washington-pulverizes-glass-and-recycling-bags-computers-and-cardboard/). | 40,000 pounds in 2024. | High |
| Rigid plastics | GGW 2024 annual report reports 25,713 pounds of rigid plastics recycled. Source: [2024 annual report](https://dcgoodwill.org/wp-content/uploads/2025/08/2024_annual_report_250801-web.pdf). | 25,713 pounds in 2024. | High |
| Book recycling | GGW Green Initiatives search result says GGW provides a free book recycling program and recycles all types of books. Source: [GGW Green Initiatives](https://mail.donations.dcgoodwill.org/community2/green-initiatives/). | No public buyer, poundage, or pricing found. | Medium-high on program existence, low on buyer/pricing details |
| Sustainability Center | GGW 2024 annual report says it operated one Sustainability Center. WTOP describes glass, cardboard, Dell, and Trex processing. Sources: [2024 annual report](https://dcgoodwill.org/wp-content/uploads/2025/08/2024_annual_report_250801-web.pdf), [WTOP](https://wtop.com/business-finance/2024/05/goodwill-of-greater-washington-pulverizes-glass-and-recycling-bags-computers-and-cardboard/). | GGW kept 48,621,862 pounds of material out of area landfills in 2024. Source: [2024 annual report](https://dcgoodwill.org/wp-content/uploads/2025/08/2024_annual_report_250801-web.pdf). | High |

### Dell Reconnect Accepted Electronics

Dell's current Reconnect page says the program accepts any brand of used tech in any condition through participating Goodwill locations. Publicly listed categories include:

- Computers
- Monitors
- Printers
- Scanners
- Hard drives
- Keyboards
- Mice
- Speakers
- Cables
- Cell phones

Source: [Dell Reconnect](https://www.dell.com/en-us/lp/dt/dell-reconnect).

Demo routing rule:

```text
if category == "E" and item is computer-related or untested electronic:
  route = "electronics_recycling" or "special_handling"
  channel = "Dell Reconnect"
```

### Trex Plastic Film Accepted Materials

The GGW/Trex release says clean, dry plastic film can be dropped off at Goodwill of Greater Washington stores. Examples include:

- Single-use plastic bags
- E-commerce mailers
- Bubble wrap
- Air cushions
- Dry-cleaning bags

Source: [GGW/Trex release](https://dcgoodwill.org/wp-content/uploads/2022/09/Goodwill-to-Recycle-Plastics-220914FNL.pdf).

Demo routing rule:

```text
if material == "plastic_film" and clean_dry == true:
  route = "plastic_film_recycling"
  channel = "Trex"
```

### Salvage Economics Caveat

GGW public sources confirm salvage partners but do not name textile salvage buyers or publish by-pound/by-bale pricing. For demo credibility, use rough labels without pretending they are exact GGW economics:

- Textile salvage: "baled salvage, estimated by weight."
- Book recycling/salvage: "bulk book recycling or salvage, buyer not public."
- Outlet/salvage: "low-retail-value item routed away from regular store floor."
- Disposal: "last resort when unsafe, contaminated, or not accepted."

## Research 5: Placeholder Demo Images

These images are suitable for a hackathon prototype. Pexels images are free-to-use under the Pexels License, but they are not CC0. Wikimedia Commons files may require attribution depending on license. For a public Devpost/readme, include attribution for Wikimedia CC BY/CC BY-SA images.

| Demo Item | Source Page | License / Usage | Direct Image URL | Caveat |
|---|---|---|---|---|
| Winter jacket / parka | [Pexels: Jacket on Hanger](https://www.pexels.com/photo/jacket-on-hanger-16341730/) | Pexels License, free to use | `https://images.pexels.com/photos/16341730/pexels-photo-16341730.jpeg?cs=srgb&dl=pexels-bjbaba-16341730.jpg&fm=jpg` | Good donated-jacket proxy. |
| Plain cotton t-shirt | [Pexels: White T-Shirt hanging on a Rack](https://www.pexels.com/photo/white-t-shirt-hanging-on-a-rack-11671964/) | Pexels License, free to use | `https://images.pexels.com/photos/11671964/pexels-photo-11671964.jpeg?cs=srgb&dl=pexels-marina-podrez-3269296-11671964.jpg&fm=jpg` | Cleaner than "slightly worn"; still usable. |
| Torn/stained bed sheet / linen | [Pexels: White, Messy Bedclothes](https://www.pexels.com/photo/white-messy-bedclothes-14616850/) | Pexels License, free to use | `https://images.pexels.com/photos/14616850/pexels-photo-14616850.jpeg?cs=srgb&dl=pexels-nadine-wuchenauer-695910-14616850.jpg&fm=jpg` | Wrinkled/messy rather than visibly torn. |
| Hardcover book | [Pexels: A Close-Up Shot of Books](https://www.pexels.com/photo/a-close-up-shot-of-books-7034774/) | Pexels License, free to use | `https://images.pexels.com/photos/7034774/pexels-photo-7034774.jpeg?cs=srgb&dl=pexels-george-milton-7034774.jpg&fm=jpg` | Strong book proxy. |
| Running shoes / athletic sneakers | [Wikimedia Commons: New shoes](https://commons.wikimedia.org/wiki/File:New_shoes_(13519423543).jpg) | CC BY 2.0 | `https://upload.wikimedia.org/wikipedia/commons/8/8d/New_shoes_%2813519423543%29.jpg` | Requires attribution if published. |
| Broken small kitchen appliance | [Wikimedia Commons: Interior of a toaster](https://commons.wikimedia.org/wiki/File:Interior_of_a_toaster,_Hillegersberg,_Rotterdam_(2022)_01.jpg) | CC BY-SA 4.0 | `https://upload.wikimedia.org/wikipedia/commons/5/51/Interior_of_a_toaster%2C_Hillegersberg%2C_Rotterdam_%282022%29_01.jpg` | Clearly reads as appliance repair/broken appliance. Requires attribution/share-alike if published. |
| Denim jeans | [Pexels: Close up of Jeans on Hangers](https://www.pexels.com/photo/close-up-of-jeans-on-hangers-16390576/) | Pexels License, free to use | `https://images.pexels.com/photos/16390581/pexels-photo-16390581.jpeg?cs=srgb&dl=pexels-wolfart-16390581.jpg&fm=jpg` | Store-display shot, but clean and realistic. |
| Glass vase / houseware | [Wikimedia Commons: Glass Vase](https://commons.wikimedia.org/wiki/File:Glass_Vase_(49320596312).jpg) | CC0 1.0 | `https://live.staticflickr.com/65535/49320596312_3c1be70331_o.jpg` | Flickr-hosted direct file may be more hotlink-sensitive than Wikimedia upload URLs. |
| Stained towel | [Pexels: White Textile with Red Stain](https://www.pexels.com/photo/white-textile-with-red-stain-7691781/) | Pexels License, free to use | `https://images.pexels.com/photos/7691781/pexels-photo-7691781.jpeg?cs=srgb&dl=pexels-karola-g-7691781.jpg&fm=jpg` | Strong stained-linen/towel proxy. |
| Children's books | [Pexels: A Stack of Baby Books on a White Table](https://www.pexels.com/photo/a-stack-of-baby-books-on-a-white-table-7946399/) | Pexels License, free to use | `https://images.pexels.com/photos/7946399/pexels-photo-7946399.jpeg?cs=srgb&dl=pexels-karola-g-7946399.jpg&fm=jpg` | Clean but usable for demo inventory. |

## Open Questions For GGW Mentors

- What exact color tag sequence and pull/markdown cycle does GGW use today?
- Does GGW use linear barcode, QR code, or both on store price tags?
- What fields are encoded in GGW price tags and Gaylord/container labels?
- Which item types are routed to ShopGoodwill vs eBay vs Amazon?
- Are textile salvage and book salvage handled by named vendors, internal bulk sale, or regional partners?
- Are salvage/recycling economics tracked by pounds, bales, Gaylords, item count, or another unit?
- Does the Sustainability Center receive only unsold/unsellable goods, or also store-generated recyclable material such as cardboard and plastic film?

## Source Index

### GGW / Goodwill Sources

- [GGW Return & Pricing Policies](https://mail.donations.dcgoodwill.org/shopping2/shopping-faqs/return-pricing-policy/)
- [GGW Rewards Club](https://mail.donations.dcgoodwill.org/shopping/rewards-club/)
- [GGW Green Initiatives](https://mail.donations.dcgoodwill.org/community2/green-initiatives/)
- [GGW 2024 Annual Report](https://dcgoodwill.org/wp-content/uploads/2025/08/2024_annual_report_250801-web.pdf)
- [GGW 2023 Annual Report](https://dcgoodwill.org/wp-content/uploads/2024/06/2023_annual_report_ONLINE.pdf)
- [GGW 2024 Audit](https://dcgoodwill.org/wp-content/uploads/2025/06/GGW-AUD1224-Final-FS_250611.pdf)
- [GGW/Trex plastic film release](https://dcgoodwill.org/wp-content/uploads/2022/09/Goodwill-to-Recycle-Plastics-220914FNL.pdf)
- [ShopGoodwill Washington storefront](https://shopgoodwill.com/washington)
- [Dell Reconnect](https://www.dell.com/en-us/lp/dt/dell-reconnect)
- [WTOP: GGW pulverizes glass and recycles bags, computers, cardboard](https://wtop.com/business-finance/2024/05/goodwill-of-greater-washington-pulverizes-glass-and-recycling-bags-computers-and-cardboard/)
- [Goodwill AZ DA Quick Reference Guide](https://learning.goodwillaz.org/wp-content/uploads/RetailOnboarding/Frontline/DA/QuickReferenceGuideDA.pdf)
- [Goodwill AZ Retail Sales Associate Overview Guide](https://learning.goodwillaz.org/wp-content/uploads/2025/01/RetailSalesAssociateOverviewGuide_V1_03.7.25.pdf)
- [Goodwill SoCal SOP binder](https://fliphtml5.com/GoodwillSoCal/vynx/Goodwill_SoCal_SOP_Binder/)

### Dashboard References

- [Oracle Retail Home / Inventory Analyst Dashboard PDF](https://docs.oracle.com/en/industries/retail/retail-home/23.1.201.0/rhaug/F80092_03.pdf)
- [Oracle Workforce Scheduling dashboard PDF](https://docs.oracle.com/cd/E12660_02/ows/acrobat/owsr503smug.pdf)
- [Peakboard Small Parts Picking Dashboard](https://templates.peakboard.com/Small-Parts-Picking-Dashboard/en)
- [Zoho Inventory Bin Locations](https://www.zoho.com/us/inventory/bin-locations/)
- [DispatchTrack routing console](https://www.dispatchtrack.com/the-ai-powered-platform-for-smarter-delivery/)

### shadcn / Recharts Sources

- [shadcn Card](https://ui.shadcn.com/docs/components/card)
- [shadcn Badge](https://ui.shadcn.com/docs/components/base/badge)
- [shadcn Table](https://ui.shadcn.com/docs/components/table)
- [shadcn Data Table](https://ui.shadcn.com/docs/components/base/data-table)
- [shadcn Progress](https://ui.shadcn.com/docs/components/progress)
- [shadcn Chart](https://ui.shadcn.com/docs/components/chart)
- [shadcn Bar Charts](https://ui.shadcn.com/charts/bar)
- [shadcn Dialog](https://ui.shadcn.com/docs/components/dialog)
- [shadcn Field](https://ui.shadcn.com/docs/components/field)
- [shadcn Select](https://ui.shadcn.com/docs/components/base/select)
- [shadcn Slider](https://ui.shadcn.com/docs/components/slider)
- [shadcn Date Picker](https://ui.shadcn.com/docs/components/base/date-picker)
- [shadcn Calendar](https://ui.shadcn.com/docs/components/calendar)
- [shadcn Popover](https://ui.shadcn.com/docs/components/popover)
- [Recharts BarChart API](https://recharts.github.io/en-US/api/BarChart/)
- [Recharts LabelList API](https://recharts.github.io/en-US/api/LabelList/)
