# Modernised chrome around the LCD — design (short, approved)

**Intent:** keep the retro LCD untouched; make everything around it feel like a modern app.
**Non-goals:** any change to the LCD's content, colours or pixel font. **Anti-goal:** gaudy effects that compete with the LCD.

## Approaches
- **Restyle custom views in place (chosen):** gradients, fake shadows, animations drawn in the existing Canvas views; no new dependencies.
- Material Components / Compose rewrite of the chrome: heavier, adds dependencies, little visual gain for four custom controls — rejected.

## Design
- Background: graphite vertical gradient.
- LCD case: rounded card, soft shadow, thin highlight edge; LCD gets rounded corners, a top inner shadow and a faint diagonal glass glare.
- D-pad: one round ring with four rounded chevrons; press highlight fades out; centre button shows ▶ when not running, ❚❚ when running.
- Touch pad: smooth surface, soft glowing thumb dot with a short fading trail; sentence-case sans-serif hint.
- Mode switch: "D-pad / Touch" sentence case, animated sliding thumb.
- Chrome text: sans-serif-medium. Shadows are faked with stacked translucent shapes (works on all API levels).
