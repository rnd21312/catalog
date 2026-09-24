# Graph Report - petnode-catalog  (2026-09-24)

## Corpus Check
- 70 files · ~56,267 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 215 nodes · 387 edges · 25 communities (13 shown, 9 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 18 edges (avg confidence: 0.86)
- Token cost: 79,895 input · 0 output

## Community Hubs (Navigation)
- Dependencies
- Admin Panel & CSV
- Orders & Catalog UI
- App Shell & Contact
- QR Generator
- Catalog Store & Sync
- README Architecture Docs
- UI Kit & Icons
- Checkout & Map
- Vercel Config
- Catalog API
- PWA & CMS Concepts
- QR Catalog Page
- Map Picker Docs
- PDF Export
- Admin Route
- Contact Methods
- Customer Route
- Order Sheet
- Product Sheet
- UI Module
- Vite Build

## God Nodes (most connected - your core abstractions)
1. `toFa()` - 25 edges
2. `price()` - 17 edges
3. `Icon()` - 12 edges
4. `Admin()` - 9 edges
5. `csvToProducts()` - 9 edges
6. `App()` - 8 edges
7. `AdminOrders()` - 8 edges
8. `CATEGORIES` - 8 edges
9. `src/lib/store.js` - 8 edges
10. `Checkout()` - 6 edges

## Surprising Connections (you probably didn't know these)
- `/src/main.jsx` --references--> `src/components/Catalog.jsx`  [INFERRED]
  index.html → README.md
- `App()` --calls--> `toFa()`  [EXTRACTED]
  src/App.jsx → src/lib/format.js
- `App()` --calls--> `useCatalog()`  [EXTRACTED]
  src/App.jsx → src/lib/store.js
- `Admin()` --calls--> `price()`  [EXTRACTED]
  src/components/Admin.jsx → src/lib/format.js
- `Admin()` --calls--> `toFa()`  [EXTRACTED]
  src/components/Admin.jsx → src/lib/format.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Customer Catalog Browse & Order Flow** — readme_catalog_jsx, readme_order_jsx, readme_checkout_jsx [EXTRACTED 1.00]
- **Admin Panel Management** — readme_admin_jsx, readme_adminorders_jsx, readme_store_js [EXTRACTED 1.00]
- **Real-time Data Synchronization Pipeline** — readme_store_js, readme_api_catalog, readme_upstash_redis [EXTRACTED 1.00]

## Communities (25 total, 9 thin omitted)

### Community 0 - "Dependencies"
Cohesion: 0.06
Nodes (30): gsap, leaflet, dependencies, gsap, html2canvas, jspdf, leaflet, react (+22 more)

### Community 1 - "Admin Panel & CSV"
Cohesion: 0.13
Nodes (23): Admin(), CATS, Editor(), Settings(), catId(), CSV_COLUMNS, csvTemplate(), csvToProducts() (+15 more)

### Community 2 - "Orders & Catalog UI"
Cohesion: 0.18
Nodes (20): AdminOrders(), fmtDate(), fmtDay(), OrderDetail(), statusOf(), Card(), Catalog(), Dock() (+12 more)

### Community 3 - "App Shell & Contact"
Cohesion: 0.13
Nodes (16): App(), isAdminPath(), loadCart(), clean(), Contact(), InstallGuide(), isIOS(), isStandalone() (+8 more)

### Community 4 - "QR Generator"
Cohesion: 0.14
Nodes (10): dots, eye(), EYES, f(), h0, logo64, PLATE, qr (+2 more)

### Community 5 - "Catalog Store & Sync"
Cohesion: 0.17
Nodes (14): SEED_PRODUCTS, adopt(), auth, blank(), commit(), emit(), listeners, ORDER_STATUS (+6 more)

### Community 6 - "README Architecture Docs"
Cohesion: 0.13
Nodes (15): /src/main.jsx, src/components/Admin.jsx, src/components/AdminOrders.jsx, /api/catalog endpoint, Blush Design System, src/components/Catalog.jsx, src/lib/csv.js, src/components/Dock.jsx (+7 more)

### Community 7 - "UI Kit & Icons"
Cohesion: 0.21
Nodes (9): FIGMA_ICONS, Accordion(), EXTRA, lockBody(), S, Sheet(), Switch(), Toast() (+1 more)

### Community 8 - "Checkout & Map"
Cohesion: 0.25
Nodes (8): Checkout(), emptyForm, MapPicker, normalizePhone(), phoneValid(), TEHRAN, Icon(), actions

### Community 9 - "Vercel Config"
Cohesion: 0.29
Nodes (6): buildCommand, framework, headers, outputDirectory, rewrites, $schema

### Community 10 - "Catalog API"
Cohesion: 0.60
Nodes (4): handler(), headers, readDoc(), writeDoc()

### Community 11 - "PWA & CMS Concepts"
Cohesion: 0.40
Nodes (5): Visual CMS, src/components/Install.jsx, PETNODE Catalog, Progressive Web App (PWA), Vercel Deployment

### Community 13 - "Map Picker Docs"
Cohesion: 0.67
Nodes (3): src/components/Checkout.jsx, Leaflet with OpenStreetMap, src/components/MapPicker.jsx

## Knowledge Gaps
- **68 isolated node(s):** `headers`, `name`, `private`, `version`, `type` (+63 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 90 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `toFa()` connect `Orders & Catalog UI` to `Checkout & Map`, `Admin Panel & CSV`, `App Shell & Contact`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Why does `csvToProducts()` connect `Admin Panel & CSV` to `Orders & Catalog UI`?**
  _High betweenness centrality (0.012) - this node is a cross-community bridge._
- **What connects `headers`, `name`, `private` to the rest of the system?**
  _68 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.06451612903225806 - nodes in this community are weakly interconnected._
- **Should `Admin Panel & CSV` be split into smaller, more focused modules?**
  _Cohesion score 0.13054187192118227 - nodes in this community are weakly interconnected._
- **Should `App Shell & Contact` be split into smaller, more focused modules?**
  _Cohesion score 0.13405797101449277 - nodes in this community are weakly interconnected._
- **Should `QR Generator` be split into smaller, more focused modules?**
  _Cohesion score 0.14166666666666666 - nodes in this community are weakly interconnected._