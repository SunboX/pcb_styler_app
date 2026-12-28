# PCB Styler examples

- RP2040 Minimal and the artwork in `copper.webp` and `../og/pcb-styler-boards.png` are based on [RP2040 Minimal Design](https://github.com/tommy-gilligan/RP2040-minimal-design). See LICENSE-BSD-3-Clause.txt.
- NodeMCU ESP12 is from [NodeMCU DevKit](https://github.com/nodemcu/nodemcu-devkit). See LICENSE-MIT.txt.
- The inline [Tabler Icons](https://tabler.io/icons) subset is from @tabler/icons 3.62.0. See Tabler-MIT.txt.

The RP2040 board reads its component models from `models.zip`. They have the
colors and markings of real parts, drawn after photos of the assembled design.
Only the model paths in the board file were changed. R1 is marked DNF in the
design and has no body. The models are unsuitable for mechanical clearance checks.

- `USB_Micro-B.step` comes from the NodeMCU board, under the same MIT license. Its
  front flange was removed, and two legs end at the surface of the board.
- All other models come from the [KiCad packages3D library](https://gitlab.com/kicad/libraries/kicad-packages3D).
  Copyright (C) KiCad. License: [CC-BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/legalcode)
  with the design exception of the KiCad libraries, as stated at the top of every
  model file. Changed on 2026-12-28: colors, and markings on the RP2040, the flash
  memory, the voltage regulator, and the crystal. The changed models are available
  under the same license.

Names and logos on the parts belong to their owners and show what the real parts
look like.

The NodeMCU board includes its own STEP models.

These STEP models were changed for ECAD Forge and PCB Styler on 2026-12-28.
All parts except the pin headers now have the colors and markings of the real
parts, drawn after photos. The LED on the module also has solder joints. Parts
beneath its closed shield, which nobody can see, were removed so that the board
opens faster. The layout and the electrical data are unchanged.
