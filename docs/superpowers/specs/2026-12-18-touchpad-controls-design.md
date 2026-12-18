# Touchpad control mode — design (short, approved)

**Intent:** a second control option where the user steers by sliding a thumb on a blank pad — no buttons to aim for.

**Goals:** two modes, D-pad (existing) and Touch; choice persisted. **Non-goals:** removing D-pad, changing swipe-on-screen or hardware keys.

## Approaches
- **Relative movement (chosen):** every ~16dp of thumb travel in a direction turns the snake that way; keep sliding to chain turns. Matches "tracks my thumb movement".
- Virtual joystick (direction = thumb position relative to pad centre): needs a fixed centre, harder to use one-handed without looking — rejected.

## Design
- Switch: small `D-PAD | TOUCH` segmented control under the control area; persisted in prefs (`controls`).
- Touch pad: ≥16dp travel → turn (dominant axis), re-anchor, chain without lifting. Quick tap = start/pause/resume.
- Feedback: faint dot follows the thumb; haptic tick on each turn.
- Shared swipe logic extracted to a pure `SwipeTracker` used by both the game screen (24dp) and the pad (16dp).
