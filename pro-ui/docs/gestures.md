# The rules, and where they come from

Each rule is kept by the code and by a test in `test/gestures.test.mjs` or
`test/fingers.test.mjs`. Where
tools disagree, the line says what was chosen.

## Dragging and turning

- **A knob is turned both ways.** Its middle is dragged up or right for more, which
  is what most tools do, since going round is hard with a mouse and jumps near the
  middle. Its ring goes round with the pointer: the hand stays under it, and the
  further out the pointer goes, the finer it turns. The pointer says which of the
  two it will be before the press. `turn="line"` or `turn="round"` gives one of them.
  [VCV](https://community.vcvrack.com/t/idea-for-better-dragging-behaviour/2838),
  [JUCE](https://forum.juce.com/t/rotary-knob-movement-sensitivity/48280)
- **Shift is fine.** Most sound tools agree.
  [FabFilter](https://www.fabfilter.com/help/pro-q/using/knobs),
  [Harrison](https://support.harrisonaudio.com/hc/en-gb/articles/14835643413149-Mouse-Keyboard-Modifiers)
- **Double-click puts a value back.** ⌥ click does too, since tools are split.
  [Native Instruments](https://docs.native-instruments.com/online-guides/crush-pack-manual/en/controls-in-the-user-interface)
  A drag whose double click does something else, such as opening a clip, keeps ⌥ for
  what it means there.
- **A click never follows a drag.** Not after one that was put back, either: what
  lies under the pointer then was not pressed.
- **Pressing Shift halfway never jumps.** Each movement is counted at the rate it
  was made at, and the first three pixels, which decide click or drag, are left out.
- **Escape puts it back.** A drag that was a mistake leaves no undo step.
- **Undo is one press for one thing done.** A run of keys that is still open is over
  by then, wherever it is on the page, and is what is undone.
- **The pointer is not locked.** Locking hides it, asks the person in some
  browsers and jumps on others.
  [What goes wrong](https://www-8jw.pages.dev/posts/figma-style-drag-inputs)

## With fingers

- **What is pressed is 44 points high.** Apple's size for a control on iOS and
  iPadOS is 44 by 44 points, and 28 by 28 the least; WCAG's stricter level asks for 44 too.
  [Apple's guidelines, a copy](https://unpkg.com/apple-hig-mcp@1.1.3/content/accessibility.md),
  [WCAG 2.5.5](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html)
- **A finger on a control may be on its way to scroll.** The way a control does
  not move is the page's. Where it moves both ways, as a clip does, the finger
  first lies still for 0.4 seconds, or the thing was chosen before.
- **A finger hides what it is on,** so the value stands 72 points above it.
- **A finger pulled away from the line goes slower.** Half the speed at 60
  points, a quarter at 120, a tenth at 180. It stands in for Shift, as a second
  finger does. The numbers are ours; nobody has tried them on a real screen yet.
- **Two fingers turn, size and zoom.** The place between them stays between them.
  A trackpad does the same: Safari tells it as a gesture, others as a wheel with Ctrl.
  [GestureEvent](https://developer.mozilla.org/en-US/docs/Web/API/GestureEvent)
- **Two fingers tapped at once undo, and three redo,** wherever they come down, as drawing
  apps on an iPad do. On keys and pads that are played they undo nothing: there two
  fingers are a chord.
- **Held still and let go is a right click.** Safari on iOS does not send one.
- **A field is 16 pixels while it is typed in,** or iOS zooms the whole page into it.
  [Why](https://takazudo-zudo-tauri.pages.dev/pj/zudo-tauri/docs/mobile/ios-input-auto-zoom)
- **A field that goes below nought has a ± button,** since the number keys of an
  iPhone have no minus.

## Without dragging

- **Every drag has another way.** WCAG 2.5.7 asks for one with a single press, and
  a keyboard alone does not count. A number is clicked and typed; a list has keys
  and still owes a press.
  [WCAG 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements)
- **Arrows a step, Page keys ten, Home and End the ends.**
  [Slider](https://www.w3.org/WAI/ARIA/apg/patterns/slider/),
  [spin button](https://www.w3.org/WAI/ARIA/apg/patterns/spinbutton)
- **Nothing pressed with a mouse is under 24 by 24 pixels**, however small it is drawn.
  [WCAG 2.5.8](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)

## Clear to read

- **Calm at rest.** One accent colour, for what is on or chosen.
  [Blender](https://developer.blender.org/docs/features/interface/human_interface_guidelines/best_practices/)
- **Never by colour alone.** A chosen tab is also bolder and underlined.
  [Evil Martians](https://evilmartians.com/chronicles/keep-it-together-5-essential-design-patterns-for-dev-tool-uis)
- **Three choices or fewer stand open; more go in a list.** The same source.
- **A word that is cut is a fault**, and the measuring counts it as one.
- **What is seldom used is folded, and says its value while folded.**
  [NN/g](https://www.nngroup.com/articles/complex-application-design/)
