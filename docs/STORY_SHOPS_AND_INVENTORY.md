# Playable chapter, shop portals and saved inventory

## Scope and references
The requested "GTA VI level" is a direction, not a deliverable achieved by this patch. Official references consulted: https://www.rockstargames.com/VI (connected Jason/Lucia story, setting and official media) and https://store.playstation.com/en-us/concept/10000730 (official edition description including clothing, hairstyles and specialised destinations). We do not have Rockstar source code, an internal build, or verified technical details of its AI/physics. No leaked build/assets, rumours or user-review claims were used as implementation requirements. This project uses its own Sochi story and existing licensed assets.

## Playable original chapter: Линия прибоя
1. **Первая смена**: speak to Ilya, deliver the reserve radio module, return for 750 ₽.
2. **Нестабильное питание**: accept the follow-up, buy a fuse at a mapped grocery/hardware counter, return and hand over one actual inventory item for 450 ₽. Without the item, the hand-in cannot advance. A fuse bought earlier is valid.
3. **Вторая частота**: accept the final job, deliver the configured block to another sampled road point, return for 1200 ₽.

Ten checkpoint stages (0–9) are saved. Existing stage-3 saves naturally resume at the second offer, without paying the first reward again. Dialogue closure changes the stage before awarding money; repeated clicks at a completed checkpoint do not re-award. Death, driving too fast or leaving the interaction radius closes the dialogue without completing it. Guidance uses the existing cyan road route. For the shopping objective, a currently loaded accessible grocery/hardware entrance is suggested; when none is available the objective explicitly asks the player to find a shop, rather than inventing coordinates.

This is a short three-job chapter with one recurring contact, not a long campaign, branching narrative, cinematics, recorded dialogue or two playable protagonists. If the source region has insufficient connected road points or no mapped supply shop, the chapter needs data/content work; no real-city playthrough is claimed here.

## Shops
Supported mapped categories: groceries/malls, clothing, pharmacy, hardware/electronics. Explicit node POIs within a building polygon can identify a store; a random commercial footprint or nearby-but-outside POI does not. Only one active portal exists: shop interiors are constructed when entering and disposed on exit. Building collision and the entrance's safe outside point are reused.

Walk toward the front door on foot, interact using the enter/exit binding, then approach the counter. Shelves, walls, counter and the seller have walk collision. The bounded common store template includes a licensed animated character as seller, existing photographic concrete/stucco surfaces, static mesh batching, stocked shelf props, register and a category sign. The selling interface is shown only near the counter. Return to the exit to leave. These are portal interiors, not surveyed interiors or street-visible seamless rooms. Shelf props are generic stock art, not a one-to-one physical object for every purchased unit.

## Inventory and economy
- Water (45 ₽): restore 20 stamina.
- Sandwich (110 ₽): restore 15 health.
- Medkit (350 ₽): restore 45 health.
- Fuse (90 ₽): supply item for the second job.
- Red shirt (650 ₽): reusable equip action for the existing outfit profile. The previously available free pause wardrobe remains; this is not a fully gated clothing progression system.

The shop validates catalogue, available cash, stock and carry limit before changing anything. A failed purchase does not charge money or add stock/items. Store stock is distinct per mapped building ID. Inventory caps are 99 per item and 128 tracked shops; no restock timer is implemented.

Use **I / РЮКЗАК** (remappable in controls; touch button available) to see carried items and use consumables/equip clothing. Full health/stamina does not waste the item; dead characters cannot consume it. The inventory blocks movement/firing and takes Escape before the pause menu. HUD cash/vitals also refresh while inside. Appearance changes retain the character rig; the first idle action now starts with full weight to avoid a T-pose while a newly loaded seller/character fades in.

Inventory and per-shop stock are included in the existing game saves/autosave, not a server account. Old saves without an inventory load empty. Explicit save/reload restores stock and items together. Stock and chapter are local, not multiplayer-authoritative. Background music and lazy Start are unchanged.

## Verification
- Production build and 141 simulation/unit tests.
- Pure tests cover atomic purchase/failure, independent stock, serialization, carry limits, valid catalogue and geometric association of node shops to footprints.
- Browser fixture `shop-story-smoke.html`: actually enter a mapped grocery portal, walk to counter, click purchase, check money/stock/backpack, serialize/restore inventory, exit, then play all three jobs through interaction/dialogue methods. Checks item-gated hand-in and exactly 2400 ₽ total with no repeated reward. Shop screenshot: `.cache/visual/shop-stock-story.png`.
- Existing browser graphics suite also covers no world/model loads before Start, interiors, weapons/grips, traffic, wardrobe and the previous roadside changes. This is synthetic browser validation, not a full-city/mobile performance or deployed-content acceptance test.
