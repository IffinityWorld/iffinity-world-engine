# Background Library

Persistent library for original story backgrounds.

## Structure

backgrounds/
  library/
    background-id/
      background.json
      original/
      processed/
  imports/
  manifests/

## Rules

- Preserve original artwork unchanged.
- Reuse backgrounds across stories through permanent IDs.
- Keep original and processed images separate.
- Store canvas dimensions and aspect ratio.
- Support 16:9 story scenes by default.
- Never overwrite an existing background.
