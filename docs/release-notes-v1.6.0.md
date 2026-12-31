# PCB Styler 1.6.0

- In 3D, open **Colors → Individual models** to hide or restore a model
  independently. For example, remove the cell from view to see a battery
  holder. The switches appear for parts with multiple loaded placements.
  They affect the current 3D view and PNG. Reopening the board restores
  the models. The switches leave project archives and CAD exports intact.
- Fresh KiCad boards use the solder mask color stored in their stackup,
  including named black and custom RGB colors. The front color applies to
  both sides when present. **Use board colors** restores the file colors
  after styling. Explicit schemes and saved 3D styles keep priority.
- STEP assemblies retain their individual body and face colors.
- Updated KiCad Toolkit to 1.3.91, PCB Scene3D Viewer to 2.2.28 and
  Trislate to 1.3.4.
