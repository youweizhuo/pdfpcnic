# Changelog

Notable changes to pdfpcnic. Versions follow [Semantic Versioning](https://semver.org/): the keys, the `.pdfpc`
fields read and the notes' length tags are the interface. Each release attaches the offline file, `pdfpcnic.html`.

## 1.12.1 (2026-12-21)

### Fixed

- **Unnumbered outlines in Touying decks.** When an outline repeats the previous slide's PDF label, pdfpcnic uses the `.pdfpc` overlay reset to give it its own thumbnail, preview, notes and timing. With the PDF alone, pdfpcnic can also recognize outlines that link to multiple unnumbered section dividers.
- The counter shows a dash on unnumbered slides. **Go to slide**, bookmarks and the end of the talk follow the deck's numbering.

## 1.12.0 (2026-11-22)

### Changed

- **Start the clock manually.** Browse slides with the keyboard, clicks, scroll wheel, or thumbnails. Click **Start** or press `s` to start the clock on the current slide. Press `p` to pause or resume.
- **Close windows on macOS.** `⌘W` closes the focused window and leaves pdfpcnic running. Closing the presenter also closes the audience and lets the display sleep. Click the Dock icon to reopen the presenter.
- **Presenter notices.** Button names stand out in the guide, slide notices, and toasts. Toasts appear at the top center and use the same colors as the guide and slide notices. On macOS, sharing guidance appears in the guide only. When a deck has no `.pdfpc` file, the empty notes pane explains how to add one.

## 1.11.0 (2026-11-21)

### Added

- **Slide and reveal position.** The counter under the talk bar shows the current slide, reveal steps and backup slides. The bar highlights the current step within the slide's planned time, and Go to slide shows the total.

### Changed

- **Presenter controls.** Start, Pause, Reset, Black, Freeze and Laser sit below the notes. Clock and audience notices sit on the current slide and name the button and shortcut to use. The layout keeps controls and notes visible in narrow windows.
- **Settings and Help.** Display, clock and pace colors have their own sections in Settings. Open files is now in Help.
- **Projector and Sharing.** The guide explains how to use a projector or share the audience window in a meeting, even on one screen. The demo deck and notes walk through both setups.

### Fixed

- Clicking the current slide starts an idle clock on that slide. The next click advances.
- The browser refits the audience window to the slide after leaving fullscreen for Sharing.
- Hovering over a presenter button at the right edge keeps the thumbnail strip closed.
- Help uses less vertical space in shorter windows.

## 1.10.0 (2026-11-19)

### Added

- **Download decks from the deck manager.** Download the latest PDF and its matching `.pdfpc` notes, when available.
- **Mac update status.** The app shows when a new version is downloading, installing, and ready for the next launch.

### Changed

- **One-minute pace margins.** Early and late margins default to one minute each and can be adjusted independently in Settings. The current-slide bar uses the late margin before changing color.
- **Mac startup.** Open local files or the demo, then click **Present** to open the audience window. The start screen puts the GitHub link next to the title. Deck servers still open shared links in the browser.

## 1.9.0 (2026-11-19)

### Changed

- **More timing formats in notes.** Use `[2m]`, `[1m30s]` or `[1:30]`. A likely mistyped length at the start of a note
  shows a warning. `[ref]` starts a reference at the beginning of a line.
- **Audience windows fit the slide's proportions** when they open or are prepared for screen sharing.
- **Deck links show download progress** and report HTTP errors for individual files.

### Fixed

- Reloading notes carries over recorded slide times and keeps a manually chosen end slide if the file's end slide
  stays the same.
- Saved runs record individual reveal step timings and preserve hidden pages and forced overlays.
- Reloading notes while sharing keeps the audience window sized to the restored slide.
- Cancelled splitter drags clear the active drag styling.

## 1.8.0 (2026-11-18)

### Changed

- **Tab moves focus.** Open Overview from Help or with `v`. Setup shortcuts work before the clock starts.
  The first advance key on the title slide starts the clock, and the next press advances.
- **Save run appears on the last planned slide** after the clock has started.
- **The presenter adapts to smaller windows.** Notes, clock and controls stay within reach, with a smaller next-slide
  preview beside the clock on narrow screens.

### Fixed

- **Recover the audience window.** The guide names the button to reopen it, and that button has a dashed red outline.
  Resuming after reload restores blackout and the frozen slide.
- **Keep notes when a replacement fails.** A broken `.pdfpc` file shows its name and the error without replacing the
  active notes or interrupting the run.

## 1.7.0 (2026-11-11)

### Changed

- **Start on the title slide.** The first keypress starts the clock without advancing the first page; the next
  navigation key advances. Holding the starting key does not skip slides. Text fields, dialogs and system shortcuts
  keep their normal keyboard behavior.
- **Clear clock notices on the current slide.** Before starting and while paused, a purple notice explains how to
  continue. Black, Freeze and clock notices share a smaller card style; Black and Freeze can still be used together.
  Start and Resume use the same purple outline, and the footer no longer repeats their instructions.
- **A compact footer:** Projector, Sharing, Open, Save run and Help sit together. Settings and Overview are highlighted,
  clickable entries in the original Help sheet. Presenter fullscreen stays available with `w`.
- **Simpler Settings:** display and clock controls first, with pace colors in an expandable section and shortcuts in
  Help. Changes still save automatically.
- **The audience cursor stays visible** in the browser and Mac app; the idle timer and mouse-tracking code are removed.

### Fixed

- Disabled toolbar buttons, including Save run, no longer highlight on hover.
- The footer leaves the thumbnail flyout's right-edge trigger clear, so hovering Help does not open it.

## 1.6.0 (2026-11-10)

### Added

- **Prepare the audience for screen sharing** in the browser and Mac app with **Audience: sharing** or `Shift+O`.
  It enlarges the existing audience window on the desktop, leaving fullscreen first if needed, and keeps the slides'
  proportions. Select that window in Tencent Meeting or Zoom to start sharing. On a Mac with one monitor, this avoids
  the fullscreen Space transition that can pause Tencent Meeting's window share when switching apps.

### Changed

- **Audience: projector** and **Audience: sharing** sit side by side, with only the prepared mode highlighted. The
  audience still opens at its normal size with the deck; neither mode is selected automatically. Clicking the selected
  projector mode brings its window forward without ending fullscreen. `Shift+W` still toggles fullscreen.
- **Selected toolbar buttons keep readable text on hover.**

## 1.5.1 (2026-11-06)

### Fixed

- **One screen: a way out of the audience's fullscreen.** Esc ends it there, after black, freeze and the laser, in the
  browser and the Mac app. With a projector, Esc still never touches the room's screen. In the Mac app on one screen,
  the audience goes fullscreen as the green button does, in a Space of its own, so Cmd+Tab, Mission Control and a swipe
  lead back to the presenter.

## 1.5.0 (2026-11-04)

### Changed

- **A note opens with its length,** `[36s]` or `[1.5min]`, in the speaker notes' own syntax, in place of a window of clock
  times. The `.pdfpc` format stays as it is, so anything that writes notes can write this. Save run writes it too.
- **References are `[ref]`,** from there to the end of the note, in place of `*ref*` paragraphs.

### Fixed

- **A hidden slide's time leaves the plan,** where it used to keep its place on the talk bar.
- **A backup slide joins the plan with its length when the end slide moves past it.**

### Deprecated

- **The timing lines of 1.4,** `**01:22 → 01:58** · 36 s`, and `*ref*` paragraphs. Files with no lengths at all still read
  them, as lengths, so a gap between windows closes up. They go in 2.0.

## 1.4.0 (2026-11-04)

### Added

- **Decks by link:** a deck server's own site opens `example.com/#k3j9x2` from the address, and the Mac app has a box to
  paste it in. The public website and the offline file don't load decks by link.
- **A deck server:** `deploy/deploy.sh` runs the container with two ports. The public one serves the site and reads decks
  by their token, as `example.com/#k3j9x2`, and can't write. The private one has a page that uploads decks, each with its
  own link; a new version keeps the link, and the highest version opens. Nothing on either port overwrites or deletes.
- **A presentation remote's black button works:** `.` blacks the screen, as `b` does.
- **Settings has a row for the talk's end,** a time or early or late, apart from the row for the clock.

### Changed

- **Clicking the clock turns it to the time of day and back,** as `t` does, instead of pausing it. Pausing stays on the
  button beside it and on `p`.
- **Only the clock shows the time of day.** The target and the talk's end stay on the talk's clock.

### Fixed

- **The thumbnails go the moment the mouse leaves them,** instead of about 0.4 seconds later.
- **The purple outline follows the scroll,** when you scroll the thumbnails with the mouse still. In WebKit it waited
  for the scrolling to stop.
- **F5 no longer reloads the page mid-talk**, as a presentation remote's start button would. It does nothing, as in
  pdfpc; Ctrl+F5 and the browser's own reload still work.

## 1.3.2 (2026-11-03)

### Added

- **The display stays on while a deck is open**, in the Mac app and the browser, as long as the presenter or the
  audience window is showing. A browser needs to be recent and the page to be on HTTPS or the offline file; Safari's
  engine waits for your first key press or click after the deck opens.

### Changed

- **The help is back to groups and tables**: Move, Audience and Presenter, a row for each key, with what nothing on
  screen shows highlighted. It's wider, and still fits its window at 1440×900.
- **Times of day say AM or PM**, so they aren't taken for the clock: the clocks under `t`, and the talk's set start
  time.
- **The line over the buttons and the target end's time are as large as the buttons' labels.**
- **The line over the buttons wraps** rather than cutting off what's too long for the column. It takes the room from
  the next slide's notes; the buttons and the clock stay where they are.
- **The line under the current slide is quieter while on time**; its late colors stand out against it.
- **Every change is checked in WebKit**, Safari's engine, as well as Chrome and Firefox.

### Fixed

- **Help and demo notes that had gone out of date**: the slide's line doesn't say by how much it's over, and the demo
  no longer mentions a slide counter or bars on the right.

## 1.3.1 (2026-10-28)

### Changed

- **Save run is a button**, by the clock, once it has run. The line over the buttons says so in purple at the end of
  a run, and no longer takes clicks.
- **Comparing two plans shows the talk run again in the other file's times**, on the presenter's own lines: this
  slide's line filled as far as the other file's time against the plan (shorter in blue, longer in orange to red),
  and the talk's line as it would stand at the end of this slide. Each thumbnail, in the strip and the overview, gets
  its slide's line too. Nothing moves when a comparison starts or ends.
- **The clock stands still while comparing**: paused if it was running, and Start, Pause and Reset leave it as it is.
- **End comparison**, in Save run's place, ends a comparison; the badge on the next slide is gone.
- **Dimming the notes is on or off**, and what you'd have said by now dims to the same grey as the next slide's notes
  and references. It used to dim by a share you set.
- **Narrower margins** at the sides of the two columns, and less space between the thumbnails.
- **The clock's button is as wide as its widest label**, so Reset beside it doesn't move when the clock pauses.

### Fixed

- **No light line along a slide's bottom edge**, seen on dark slides: a slide drawn a fraction of a pixel taller than
  its picture left its last row partly the white page behind it.

## 1.3.0 (2026-10-28)

### Added

- **Save a run's times:** at the end of a run through the talk, on the end slide or past it, the line over the
  buttons offers in purple to save them: a click saves the times you took as a `.pdfpc` file of timing lines, each
  slide's window as long as it took, named for the PDF and the time, as `talk-20261028-1430.pdfpc`. The browser
  downloads it; the Mac app puts it beside the PDF.
- **Compare two plans:** a `.pdfpc` file with another name than the deck's, dropped on the window or chosen with the
  deck, is compared with the deck's plan instead of replacing it. A saved run, say, or an earlier export.
  - This slide's line and the talk's each split in two, the deck's plan over the other in purple. Under them, both
    times and the difference: longer in orange, shorter in blue.
  - The other file's note for this slide takes the next slide's notes' place. The words either note doesn't have are
    marked, as a word diff marks them: struck in red in the deck's, green in the other.
  - A purple badge on the next slide says it's on, and a click on it ends it. Moving through the slides doesn't start
    the clock.
  - Another file of another name dropped then is compared instead; a new export of the deck's own file keeps the
    comparison.
- **docs/roadmap.md** says what's being weighed and what was left out, and why.

### Changed

- **`l` turns the laser on and off**, as its button says, and the demo deck says so. pdfpc's `2` and `1` still work.
- **The next slide is a little dimmer than the current one**, as in Présentation.app, a touch less.
- **The line over the buttons never wraps**: what doesn't fit ends in "…", and its tooltip has it all.

### Fixed

- **The next slide no longer shows dark or blurry for a moment** after a step into a new slide: what the next slide's
  place shows after the next step is drawn ahead, as the next step itself was. It showed most with a 4K projector or a
  large Retina screen, where a slide takes about a second to draw.

## 1.2.10 (2026-10-28)

### Changed

- **One line over the buttons, colored by what it says:** yellow for the next thing to do, as the outlined button it
  names; orange for something in the way; purple for a hint; grey for a fact. It used to be two lines in two styles,
  saying what was going on rather than what to do.
  - Before the talk: the audience window's next step, then "Ready: press s to start the clock", after where the
    audience is fullscreen or, with a start time in the `.pdfpc` file, how long until it.
  - After a rehearsal: click Reset before the talk (it was a passing note).
  - One screen only: the keys for a second one on this system (Mac, Windows or Linux), not only Windows'.
  - Paused, and with the laser on, the keys to go on; on the last planned slide, that backup slides follow.
  - Its line is kept while empty, so the next slide's notes over it keep their size.
- **The clock is purple while paused.**
- **The thumbnail under the mouse is outlined in purple** at once, and the space under each thumbnail counts as its
  own, so the outline doesn't blink between them.
- **The thumbnails' drawer is narrower around the same thumbnails**, and comes in within 64 px of the right edge (was
  40).

### Fixed

- **Starting the clock on slide 1 no longer asks to reset it**, as if after a rehearsal.

## 1.2.9 (2026-10-28)

### Added

- **The Mac app opens a PDF with its notes**: the `.pdfpc` file of the same name beside it, as pdfpc does, whether
  the PDF comes from the Finder, File › Open, the page's own file chooser or a drop on the window. A `.pdfpc` file
  chosen or dropped with it still wins.
- **The Mac app says when it has updated itself**: once a newer version is in place, a line in yellow on the start
  page, and a word once, that it opens at the next launch. The update itself stays silent.

### Changed

- **The link to the source** on the start page is larger, with GitHub's mark.

## 1.2.8 (2026-10-28)

### Added

- **Rest the mouse on a thumbnail to see its slide large**, in the next slide's place; the next slide comes back as
  the mouse leaves the thumbnails. The audience sees nothing of it.
- **`t` turns the clocks to times of day**, and back (clicking the talk's line no longer does).
- **`e`, or a click on where the talk would end, shows how early or late instead**, and back. Its tooltip says which.

### Changed

- **The target end's time** shows in red over where the talk would end, instead of the projected end under the red
  line.
- **This slide's planned part is solid yellow** on the talk's line.
- **`[` and `]` size both slides**, the next with the current, and so do the handle and `0`.
- **The help** is one set of lists; what nothing on screen shows is highlighted in them.
- **Neither clock is bold**, however late.
- **Links on the slide are outlined in magenta**, hyperref's color for links, rather than yellow.
- **The thumbnails are back to their size before 1.2.7**, in a slightly narrower drawer.
- **The next slide's notes scroll**, and sit closer to the clock; the buttons sit closer to their lines, and the
  slides closer to the top.
- **The README** is shorter.

## 1.2.7 (2026-10-28)

### Added

- **Sections from the PDF's outline** (its bookmarks, as Beamer and Typst write them) divide the thumbnails and the
  overview, each by its name. An outline that names nearly every slide, rather than grouping them, is left out.
- **The next slide's notes, in grey**, under the clock: how it starts, as much as fits, fading where it's cut.
  Nothing shows when they're the current slide's again, as on a reveal step.
- **`0` puts the layout back as at first**: equal columns, the current slide full size.

### Changed

- **The two columns mirror each other** as they start: the talk's line along the next slide's foot as this slide's
  is along the current one's, Start or Pause and Reset level with Black, Freeze and Laser, and the clock level with
  the notes' first line. Both lines are half again as thick.
- **The talk's line** shows this slide's planned part in see-through yellow over time spent, instead of a row of
  slide blocks, and under its red line where the talk would end, not bold; the target's own time is gone.
- **The clock's row:** the clock, and at its right where the talk would end, as large, colored by the pace; hover
  over it for how early or late. The early or late words are gone.
- **Times of day for all the clocks:** clicking the talk's line (or Settings) turns the clock to the time of day, and
  where the talk would end with it.
- **`ref` paragraphs show in grey.**
- **Thumbnails:** wider and sharper, and they come in once the mouse rests within 40 px of the right edge (was 24),
  watched from the mouse's position, so nothing there takes the clicks.
- Less room above the slides, and between the slide's buttons and the notes.

## 1.2.6 (2026-10-28)

### Changed

- **Filled yellow is what's on, a yellow outline what to press next.** Black, Freeze, the laser and fullscreen fill
  yellow while on; the audience's next step, Start, and Reset (while paused, or after a rehearsal) are outlined, one
  at a time. The purple is gone.
- **Start, Pause and Resume are a labeled button again**, beside the clock's digits.
- **Reset and both windows' fullscreen sit together** at the foot of the right column, the audience's last; Overview,
  Settings, Help and Open… are the row under them. Under the current slide: Black, Freeze and Laser.
- **The thumbnails' edge is wider**, 24 px, still inside the window's margin.

### Fixed

- **Buttons at the foot keep their state under the mouse:** Reset's red "Click again to reset" showed white while the
  mouse was still on it.

## 1.2.5 (2026-10-28)

### Changed

- **The notes dim like a typewriter:** a character at a time, with a sharp edge instead of a soft fade. Long notes
  still move on one character at a time.
- **The clock's button is an icon beside it:** ▶ starts or resumes the clock, ❚❚ pauses it. **Reset** moved to the
  foot of the column, away from them.
- **Purple is what to press next, yellow is what's on.** The audience's next step, Start, and Reset (while the clock
  is paused, or back on slide 1 after a rehearsal) turn purple, one at a time. Black, Freeze, the laser and
  fullscreen light yellow while on.
- **Under the current slide: the audience's button, Black, Freeze and Laser**, everything about what the audience
  sees. Presenter fullscreen joined Overview, Settings, Help, Open… and Reset at the foot of the right column.
- **Until the talk starts, the line under the talk bar says what to do with the audience window**, in bold. After
  that it only answers a key, such as `Shift+W` in Firefox.
- **The thumbnails come in from the right edge:** rest the mouse there and they slide in over the page; they go once
  it leaves them. The two columns share the window equally by default.
- **No "over" time under the current slide's line:** its color says so, and the early or late by the clock.

## 1.2.4 (2026-10-28)

### Changed

- **A deck waits on the start page for Present.** Chosen or dropped, it shows with its files, slides and length;
  **Present** (or `Enter`) opens the presenter and, in the same click, the audience window, so every browser allows
  it and the browser and the Mac app go the same way. **Resume** and **Try the demo** open it in their click too.
  Dropping the `.pdfpc` after the PDF adds it to the waiting deck. A deck opened from the Finder, or with one open
  already, opens at once.
- **The audience window is part of the presenter's** in the Mac app: it has no close of its own, and `Cmd-W` closes
  the presenter, the audience with it. In the browser, `o` brings it back if it's closed.
- **The version sits by the name**, larger: "1.2.4", or "1.2.4 for Mac" in the app.
- **The start page's words:** the website says your slides open in the browser and aren't sent anywhere; the app's
  page says "on your Mac" and drops the lines about uploads and the network.

### Fixed

- **No black line at the edge of the Mac app's audience window.** The slide's size was rounded down to whole points,
  so a window a fraction of a point off the slide's shape, as the app opens it on many screens, kept one point of
  black at the top or the right. Letterbox bars are now even on both sides.

## 1.2.3 (2026-10-28)

### Changed

- **The laser follows the mouse over the presenter's slide only**, as in Présentation.app, in the browser and the Mac
  app. The mouse over the audience window no longer moves it: Firefox on the Mac doesn't report the mouse over a
  window that isn't the active one, so pointing there showed nothing.

## 1.2.2 (2026-10-27)

### Changed

- **The two fullscreen buttons sit together** under the clock, audience over presenter, each lit while on and
  pressed again to end it. The presenter's has left the toolbar.
- **`Esc` steps back one thing at a time**, the same in the browser and the Mac app: it closes the help or the
  overview, then ends black, freeze and the laser, then leaves the presenter's fullscreen. It never takes the audience
  out of fullscreen. In Chrome and Edge, pdfpcnic has `Esc` in fullscreen too, and holding it down leaves fullscreen.
- **Early or late is as large as the clock.**
- **The bar shows its ends at the red line:** the target end over it (`10:00`), and where the talk would end under
  it, on the clock or, with a click on the bar (or in Settings), as times of day.
- **The time of day has left the toolbar's corner**: the bar shows it, a click away.
- **The help sheet leads with what nothing on screen shows:** notes and slide sizes, `Esc`, dragging the dividers,
  clicking the bar, and dropping a `.pdfpc` file to add notes. The ways to move and the keys the buttons already show
  follow in short lines, then the pace legend. It fits its window, and the legend no longer runs into its own text.

## 1.2.1 (2026-10-27)

### Changed

- **The audience window opens with the deck.** In the Mac app it opens behind the presenter, and `Shift+W` then puts
  it fullscreen on the projector. A browser opens a window only right after a click or key. After a dropped file,
  the yellow button by the clock still offers it (`o`), and allowing pop-ups for the page lets it open by itself.
- **The Mac app updates itself whole.** It downloads each new release and puts it in place of itself, wherever it is.
  The new version opens at the next launch, and macOS doesn't stop it, even when the app's own code changed. Releases
  now attach just the two downloads, `pdfpcnic.html` and `pdfpcnic-mac.zip`.
- **The Mac app installs with one line in Terminal** (see the README), with no Open Anyway.

1.2.0 can't update itself to this version: install it once more.

## 1.2.0 (2026-10-27)

### Added

- **pdfpcnic for the Mac**: `pdfpcnic-mac.zip`, attached to each release from now on. It's the same presenter, in an
  app of its own, for macOS 12 or later on Apple silicon or Intel.
  - `Shift+W` puts the audience fullscreen on the projector, whatever the screens, with nothing to allow first.
  - The audience window is frameless, and macOS draws the slides, in both windows, with its own PDF engine, as
    Preview does.
  - Fullscreen is instant, with no animation and no new Space, as in Présentation.app, and keys go on to the
    presenter window.
  - Decks open from the Finder (Open With › pdfpcnic), with File › Open, or by dropping them on the window.
  - **Updates come by themselves.** The presenter page downloads from each release in the background and opens at the
    next launch, never mid-talk. A release that changes the app itself is offered as a download, once.

  The app isn't signed by an Apple developer account: the first time, open it, then click Open Anyway in System
  Settings › Privacy & Security.

## 1.1.3 (2026-10-27)

### Changed

- **Links work on turned pages** too (a PDF page with its own rotation). They used to be left off.
- **For contributors:** the code is split into the talk (`src/core/`), the presenter page (`src/ui/`) and the
  browser's side (`src/web/`), behind the ports in `src/platform.ts`, so another platform, such as a native Mac app,
  can provide its own windows and PDF engine. See [docs/architecture.md](docs/architecture.md). The core has unit
  tests, `npm test`, which need Node 22.18 or later.

## 1.1.2 (2026-10-27)

### Changed

- **Errors stay until you close them**, above the notes that come and go, and their text can be selected to copy.
  They add the browser's own reason where there is one.
- **Firefox and Safari aren't offered `Shift+W` for the audience**, since only Chrome and Edge can make it fullscreen
  from the presenter window. There, once the audience window is open, the yellow button says to double-click it (and
  brings it forward), and `Shift+W` pressed in the presenter says the same instead of showing an error.

### Fixed

- **Closing the audience window shows at once**: the button goes back to "Open audience window" right away, instead
  of offering fullscreen for a second or more (up to three in Firefox).
- **The audience window stays on the projector when it leaves fullscreen** in Chrome and Edge. Chrome used to put it
  back where it opened, on the presenter's screen, where it hid behind the presenter and looked closed.
- **The audience stays sharp while the presenter's tab is hidden** behind another tab. pdf.js draws in steps timed to
  the presenter window's animation frames, which a hidden tab doesn't get, so new slides stopped half-drawn and the
  audience showed a blurry thumbnail until you came back.

## 1.1.1 (2026-10-27)

### Changed

- **One yellow button at a time**, the next thing to press: the audience's steps come first, then the clock's. Before
  the talk, Start turns yellow once the audience is fullscreen.
- **Messages, the key list and the demo deck say "clock"**, as the buttons do, instead of "timer" in some places.

## 1.1.0 (2026-10-27)

### Changed

- **`Shift+W` puts the audience fullscreen on the projector**, in one key press. `o` opens the audience window on
  your screen; `Shift+W` then makes it fullscreen on another screen (an external one over the laptop's own), or where
  you dragged it. Chrome picks the screen itself, so the window no longer has to be moved there first, which could
  leave it on the wrong display in Chrome on Windows. It no longer moves on its own when it opens.
- **A yellow button under the clock gives the audience's next step**: open the audience window, then make it
  fullscreen (naming the screen). It replaces the Audience button in the toolbar, and turns plain once the audience is
  fullscreen.
- **Start/Pause and Reset buttons sit under the clock**, always in sight, instead of a Reset that appeared only while
  paused. What to press next is yellow: Start before the clock starts, Resume while paused. While the clock runs,
  Reset takes a second click; the reset keys still work only while paused.
- **No more line of text under the clock**, so nothing there moves as the clock starts, pauses or resets. The buttons
  show the clock's state; the rest is in their tooltips and in the message at the bottom.
- **Back on slide 1 with time on the clock, Reset turns yellow** and a message asks whether to reset before you start:
  a look through the slides before the talk starts the clock and would throw the pace off.

## 1.0.1 (2026-10-26)

### Changed

- **The talk bar shows where the talk would end.** The line of time spent goes on, paler, to the projected end, so
  you see how far it is from the red line. The line sits right under the slides, and the bar is a little taller.
- **This slide's line moves smoothly**, a pixel at a time, and the notes dim with a soft edge that fades a character
  at a time, instead of both jumping once a second. Each is redrawn only when it has changed, a few times a second.
- **Early and late beside the clock are bigger**, and on time shows nothing.
- **The pace sliders in Settings are shorter** (up to 3 minutes early and 5 minutes late, or 10 to 20% of the talk),
  so the useful values are easier to set.

## 1.0.0 (2026-10-26)

The first stable release: the presenter, its pace display and the offline file are complete for talks given with
pdfpc files, and the site can now be self-hosted.

### Added

- **Self-hosting.** A container image (nginx, about 25 MB) and a Podman Quadlet unit that runs it as a service and
  starts it with the server. See [docs/self-hosting.md](https://github.com/youweizhuo/pdfpcnic/blob/main/docs/self-hosting.md).
- **Links in the PDF** work, in the presenter and the audience window: a jump to another page (back returns), a web
  link in a new tab, and PDF actions such as next page and back. The presenter outlines links; the PDF's own link
  borders stay hidden.
- **Forget**, beside **Resume** on the start page, removes the kept deck from the browser, for when you leave a
  shared computer.
- **PDFs that don't embed their fonts, and scanned images**, render on the site as in Firefox: pdf.js fetches its
  CMaps, standard fonts and JBIG2/JPEG 2000 decoders when a PDF needs them. The offline file stays without them.
- **Backup slides** (after `endSlide`) can carry their own length, `**45 s**`, which the line under the slide runs
  against. They're off the plan, so early/late goes on from the last planned slide you were on.
- **Time per slide over visits**: come back to a slide and its line goes on where it stopped.
- **Drag handles** to trade the current slide's size for notes, and to resize or hide the thumbnails.
- **Firefox is tested**: an end-to-end check runs the main path in both builds. Place the audience window by hand
  there.
- **Third-party licenses**, as `licenses.txt` on the site and inside the offline file.

### Changed

- **The demo deck is fetched when you ask for it**, and the offline file leaves it out: 60 KB less to load on every
  visit.
- **A Content Security Policy** on the site: scripts, workers and connections come from the site alone, so nothing in
  a PDF or a note can load code or send anything elsewhere.
- **One clock line**: elapsed time on the left, early or late on the right, counted as if you moved on now. The
  numbers turn over together, once a second.
- **This slide's time** is a slim line along the foot of the slide, flush with its edges, and the notes dim character
  by character as its planned time passes. Bars are square-cornered.
- **The audience window goes fullscreen** from a key pressed in it, too.

### Fixed

- The clock no longer freezes between page turns while the audience window is fullscreen on the other display (Chrome
  took the presenter for hidden and slowed its timers).
- In the offline file, reopening the audience window after the presenter reloaded left it frozen on the old slide;
  the stale window is now replaced.
- Opening a deck while the previous one is still drawing no longer logs an error.

## 0.9.0 (2026-10-26)

- This slide counts your time on it, against its planned length.
- Notes dim as the slide's planned time passes (Settings sets how much).

## 0.8.0 (2026-10-26)

- Pace levels in time or as shares of the talk; defaults: early is fine up to 1 minute, late is serious from 1 and
  very serious from 2.
- Time spent is a thin line under the talk bar.

## 0.7.0 (2026-10-26)

- Pace colors in levels: late always shows, deeper as it gets serious; early only past a slack.

## 0.6.0 (2026-10-26)

- A fixed, two-row talk bar colored by pace, with a red line at the target end.
- Black and freeze show as a card over the current slide; the toolbar shows buttons with their keys.

## 0.5.0 (2026-10-26)

- Reveal steps with windows of their own (forced overlays) count in the plan.
- The next step and slide render first; the rest wait until the machine is idle.

## 0.4.0 (2026-10-26)

- Settings (`,`): current slide, notes and laser sizes. Decks without timing lines get an even pace.

## 0.3.0 (2026-10-26)

- All the time under the next slide. Reset works only while the timer is paused.

## 0.2.0 (2026-10-26)

- Présentation.app's clock, and a pace panel read from timing lines such as `**01:22 → 01:58** · 36 s`.

## 0.1.0 (2026-10-25)

- First release: pdfpc keys and `.pdfpc` files, Présentation.app's presenter view, an audience window placed on the
  projector, laser, black, freeze, overview, resume after a reload, and the offline file.
