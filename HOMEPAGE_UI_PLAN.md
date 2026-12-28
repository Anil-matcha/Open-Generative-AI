# Open-Generative-AI Homepage UI Plan

## Goal

Adapt Freefield's Explore-page layout for OpenGen while keeping OpenGen's brand, supported studios, routes, and localization. The page uses the same visual hierarchy: compact top bar, horizontal featured cards, a lead panel beside six launch tiles, a masonry studio gallery, and a three-card how-it-works section.

The page presents OpenGen capabilities only. It does not add Freefield's ComfyUI runtime, model packs, GPU picker, or VRAM map.

## Page structure

1. **Compact OpenGen top bar**
   - Keep the OpenGen mark and add Explore, Image Studio, Video Studio, Audio Studio, Explore Apps, and Workflows links.
   - Keep language links and a primary create action; collapse navigation into a mobile menu.

2. **Featured studio rail**
   - Show one wide card for every current OpenGen tool destination in the same horizontal rail.
   - Use each destination's preview art, a category label, a bold title, and a short description over a dark gradient.
   - Let each card open its existing OpenGen route; provide previous and next controls on desktop and horizontal scrolling on touch screens.

3. **Lead panel and six quick-launch tiles**
   - Pair the product headline and create/browse actions with launch tiles for Image, Video, Audio, Cinema, AI Clipping, and Workflows.
   - Keep the Freefield Explore split-grid treatment on desktop; stack the lead panel above a 2-column tile grid on mobile.

4. **AI Influencer character showcase**
   - Place the AI Influencer heading, short description, Try it action, and responsive character row below the featured rail and lead panel with its launch tiles.
   - Use the existing character type images from the OpenGen Influencer Studio (Human, Elf, Amphibian, Reptile, Crocodile, Mantis, Bee, and Octopus); each card and the CTA open the existing studio route.

5. **OpenGen feature gallery**
   - Use the masonry gallery treatment for all current OpenGen studio destinations, including Layers, Motion Control, Vibe Motion, Lip Sync, Body Swap, Marketing, Agents, Design Agent, AI Influencer, Workflows, and Apps.
   - Give every destination its own generated thumbnail, using the reference page's cinematic media-first treatment.
   - Use OpenGen labels and routes, with captions appearing on hover, keyboard focus, or permanently on touch screens.

6. **How it works**
   - Show three compact cards: choose a tool, give it direction, and create/refine the result.

## Visual direction

- Follow Freefield's Explore-page proportions, spacing, card radii, navigation density, featured rail, split launch grid, and masonry treatment.
- Use a near-black canvas, charcoal panels, Archivo display text, Inter body text, and the lime accent `#e8ff5a` used by the reference layout.
- Keep OpenGen's logo, studio names, descriptions, preview assets, icons, and feature destinations.
- Keep the top navigation labels short (Image, Video, Audio); the feature cards can use their full OpenGen names.
- Maintain keyboard-visible focus, descriptive link labels, reduced-motion-friendly native scrolling, and responsive layouts.

## Routing and localization

- Render the landing page at `/`, `/zh`, and `/ar` using OpenGen's existing locale copy and route helpers.
- Keep `/studio` and existing studio routes intact. Every launch action points to an OpenGen route.
- Preserve right-to-left layout for Arabic and the existing Chinese and Arabic copy.

## Verification

- Confirm desktop and mobile layout in the browser, including the touch-scroll hero rail and absence of page-wide horizontal overflow.
- Confirm localized home routes render with their expected language and direction.
- Run the production build and inspect `git diff --check` before handoff.
