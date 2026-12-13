# Third-party notices

## GTA Luxembourg simulation modules

Adapted source files under `src/lux/` originate from:

- Repository: https://github.com/donmutti/city
- Project: GTA Luxembourg
- Upstream package metadata: `package.json` declares `"license": "ISC"`.
- Upstream attribution: the repository did not contain a separate root `LICENSE` file or a copyright-holder field in its package metadata at the time this port was prepared. The source URL is retained here so the original project and its contributors remain identifiable.

The ISC permission and warranty notice, as declared by the upstream package metadata:

Copyright (c) contributors to donmutti/city

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

## OpenStreetMap data

© OpenStreetMap contributors. Data is available under the Open Database License (ODbL) 1.0:
https://www.openstreetmap.org/copyright

The Geofabrik regional PBF is a derivative extract of OpenStreetMap data. The generated `city.json` and streamed map chunks remain attributed to OpenStreetMap contributors and subject to the applicable ODbL obligations.

## Terrain data

The heightfield is generated from AWS Terrain Tiles / Mapzen Terrarium. Terrarium uses 256×256 RGB PNG elevation tiles, decoded as:

`elevation_metres = (R × 256 + G + B / 256) − 32768`

Source: https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png

Check the upstream tile/service terms before redistributing generated terrain data.
