# BOUNCE! — Studio Art Direction Bible (`Phase 1`)

## 1. Visual Anchor: *Tactile Obsidian & Bioluminescent Glass*
- **Design Fusion:** Sculptural architectural facades inspired by *Monument Valley* (stepped stone geometry, recessed archways, clean beveled planes) fused with tactile matte vinyl-toy characters and precision bioluminescent frosted-glass portals.
- **No Cheap Neon Clutter:** Zero per-frame `ctx.shadowBlur`, zero oversaturated rainbow soup, and zero flat single-color primitives (`circle/rect`). Every surface carries at least three readable depth cues: directional fill gradient, shadowed bevel edge, and crisp top-left key/rim catchlight.
- **Directional Lighting Model:**
  - **Primary Key Light (Top-Left, ~315 deg):** Cool moonlight/bioluminescent wash hitting upper-left rims of club stone facades, stanchion posts, guest shoulders, craniums, hats, and beveled glass frames.
  - **Bounce & Portal Rim Lights:** Bottom-left portal radiates Coral Crimson (`#ff3b6b`), bottom-right radiates Bioluminescent Mint (`#14f1d9`), and upper VIP mezzanine radiates Champagne Brass (`#ffd166`).
  - **Retina Crispness:** Canvas backs to `dpr = Math.min(window.devicePixelRatio || 1, 2)` across both main playfield (`400×700` logical) and offscreen sprite caches.

---

## 2. Color Palette Matrix & 6 Club Atmospheres
| Club # | District Name | Primary Mood & Motif | Deep Obsidian Ground | Rim / Key Accent |
| --- | --- | --- | --- | --- |
| **1** | **Neon Alley** (`arch_monolith`) | Rain-slicked basalt arches & fluted pilasters | `#080b18` -> `#04060d` | Magenta-Rose (`#ff4d94`) & Cyan Wash |
| **2** | **Velvet Bass** (`bass_cathedral`) | Deep cobalt acoustic cathedral & bass louvers | `#061124` -> `#030812` | Electric Azure (`#38bdf8`) & Warm Amber |
| **3** | **Disco Orbit** (`orbital_prism`) | Brass planetarium arches & concentric rings | `#140b20` -> `#07040e` | Champagne Gold (`#facc15`) & Plum Haze |
| **4** | **Rooftop VIP** (`skyline_terrace`) | Stepped penthouse skyline & dusk-amethyst parapets | `#120d26` -> `#060410` | Royal Orchid (`#c084fc`) & Ice Mint |
| **5** | **Cyber Cellar** (`cyber_vault`) | Hexagonal subterranean reactor & bioluminescent conduits | `#04151a` -> `#02080c` | Bioluminescent Jade (`#00f5d4`) & Steel |
| **6** | **Grand Afterhour** (`grand_obelisk`) | Towering gilded obsidian obelisk & aurora halo | `#170916` -> `#060309` | Ruby Rose (`#fb7185`) & Champagne Brass |

### Accessibility Overrides
- **High-Contrast Colorblind Mode:** Obsidian pitches to pure `#020305` for maximum silhouette separation; portals add redundant geometric pattern language (diagonal hazard stripes on Reject Chute, bold inner double-check bevel on Admit, triple-pip crown geometry on VIP) so zero rules rely on color alone.

---

## 3. Four-Tier Visual Hierarchy (60fps Readability)
1. **Tier 1 (Immediate Cognitive Read — `100%` Contrast):** Active guest silhouette, tactile props/headwear/eyewear, rotating segmented Patience Halo, Live Drag Stamp Crest, and the **Rule Announcement Plaque** (`RULE_ANNOUNCE`).
2. **Tier 2 (Spatial Decision Anchors — `70–90%` Contrast):** Stage floor plinth (`cx=200, cy=455`) with recessed directional light conduits, the **3 Sculpted Portals** (`LEFT OUT`, `RIGHT IN`, `UP VIP`), and material-distinct Stanchions + Rope.
3. **Tier 3 (Environmental Storytelling — `40–65%` Contrast):** Beveled DJ Lounge Window (animated spectral equalizer + dual spinning turntables + DJ silhouette + 5 vector Comedy Disaster vignettes) and the translucent **Next Guest** waiting behind the velvet rope.
4. **Tier 4 (Atmospheric Depth — `15–35%` Contrast):** 3-layer pre-baked Monument Valley facade + perspective stone floor with procedural mineral grain + subtle parallax ambient spotlight & drifting bioluminescent motes.

---

## 4. Per-Element Micro-Detail & Zero-Emoji Specification
- **Floor Plinth & Conduits:** Circular beveled obsidian dais directly beneath active guest + three sunken glass channels connecting stage pad to `LEFT`, `RIGHT`, and `UP` portals that illuminate proportionally to drag ratio (`0..1`).
- **3 Spatial Portals:**
  - `LEFT` Reject Chute: Angled hazard-bevel vault slot with crimson edge LED & crisp vector exit chevron.
  - `RIGHT` Admit Archway: Frosted bioluminescent glass door with diagonal specular reflection & vector checkmark seal.
  - `UP` VIP Mezzanine: Stepped champagne-brass art-deco gate with faceted 5-point star emblem and live VIP trigger pips (`vipCountdown` counter pips / active `vipCueTrait` medallion).
- **Guests (`drawGuestCharacter`) & Trait Badges (`drawTraitBadge`):** Ground contact shadow + 3-stop vinyl-toy torso gradient + tailored lapel + cheek warmth + eye specular catchlights + reactive impatient brow (`patienceRatio < 0.30`). All `17` traits (`CROWN`, `TOP_HAT`, `BEANIE`, `HORNS`, `SHADES`, `MONOCLE`, `STAR_GLASSES`, `VR_VISOR`, `COFFEE`, `BOOMBOX`, `BALLOON`, `SKATEBOARD`, `VIP_PASS`, and `4` silhouettes) are pure layered vector geometry with zero OS emoji characters.
- **Cosmetic Material Differentiation (`COSMETICS`):**
  - **Ropes:** Plush Velvet cylinder / Sculpted interlocking Gold Chain links / Dual Cyber Plasma Tubes / Braided Royal Cord + central gold tassel.
  - **Stamps:** Double-bevel Obsidian Plate (`stamp_classic`), Chamfered Cyber Reticle (`stamp_neon`), Octagonal Gilded Crest (`stamp_gold`).
  - **Trails:** Tapered Bioluminescent Ribbon (`trail_spark`), Rotating Prism Diamonds (`trail_confetti`), Dual Precision Laser Rails (`trail_laser`) powered by zero-allocation `Float32Array` ring history on pooled `FlyingGuest` slots.
