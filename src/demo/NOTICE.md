# PCB Styler examples

- RP2040 Minimal and the artwork in `copper.webp` and `../og/pcb-styler-boards.png` are based on [RP2040 Minimal Design](https://github.com/tommy-gilligan/RP2040-minimal-design). See LICENSE-BSD-3-Clause.txt.
- NodeMCU ESP12 is from [NodeMCU DevKit](https://github.com/nodemcu/nodemcu-devkit). See LICENSE-MIT.txt.
- The inline [Tabler Icons](https://tabler.io/icons) subset is from @tabler/icons 3.62.0. See Tabler-MIT.txt.

The ten original, simplified VRML component models in `models.zip` were created
for ECAD Forge from package dimensions and pad positions. They illustrate the
RP2040 assembly and are unsuitable for mechanical clearance checks. R1 is
marked DNF in the design. The NodeMCU board includes its own STEP models.

Three of these STEP models were changed for ECAD Forge and PCB Styler on
2026-12-28. The USB socket, the ESP-12 module with the marking on its shield,
and the LEDs now have the colors of the real parts. The LED on the module also
has solder joints. The layout and the electrical data are unchanged.
