# Credits

Direct dependencies and development tools. Fontsource supplies Cormorant Garamond and Inter under the SIL Open Font License.

| Package                                   | Version  | License    |
| ----------------------------------------- | -------- | ---------- |
| @aws-crypto/sha256-js                     | 6.0.1    | Apache-2.0 |
| @aws-sdk/client-dynamodb                  | 3.1194.0 | Apache-2.0 |
| @aws-sdk/client-sfn                       | 3.1194.0 | Apache-2.0 |
| @napi-rs/canvas and Linux x64 GNU binding | 1.2.1    | MIT        |
| fflate                                    | 0.8.4    | MIT        |
| wawoff2                                   | 2.0.1    | MIT        |
| @fontsource/noto-sans-devanagari          | 5.3.2    | OFL-1.1    |
| @fontsource/noto-sans-telugu              | 5.3.1    | OFL-1.1    |
| @fontsource/noto-sans-tamil               | 5.3.1    | OFL-1.1    |
| @fontsource/noto-sans-bengali             | 5.3.1    | OFL-1.1    |
| d3-geo                                    | 3.1.2    | ISC        |
| @types/d3-geo                             | 3.1.1    | MIT        |
| topojson-client                           | 3.1.0    | ISC        |
| @types/topojson-client                    | 3.1.5    | MIT        |
| world-atlas                               | 2.0.2    | ISC        |
| @aws-sdk/client-s3                        | 3.1194.0 | Apache-2.0 |
| @aws-sdk/credential-provider-node         | 3.973.2  | Apache-2.0 |
| @aws-sdk/lib-dynamodb                     | 3.1194.0 | Apache-2.0 |
| @aws-sdk/s3-presigned-post                | 3.1194.0 | Apache-2.0 |
| @aws-sdk/s3-request-presigner             | 3.1194.0 | Apache-2.0 |
| @eslint/js                                | 10.0.1   | MIT        |
| @fontsource/cormorant-garamond            | 5.3.1    | OFL-1.1    |
| @fontsource/inter                         | 5.3.2    | OFL-1.1    |
| @smithy/protocol-http                     | 5.6.2    | Apache-2.0 |
| @smithy/signature-v4                      | 5.7.6    | Apache-2.0 |
| @tailwindcss/vite                         | 4.3.5    | MIT        |
| @types/aws-lambda                         | 8.10.165 | MIT        |
| @types/node                               | 24.19.5  | MIT        |
| @types/react                              | 19.3.4   | MIT        |
| @types/react-dom                          | 19.3.0   | MIT        |
| @types/ws                                 | 8.18.2   | MIT        |
| @vitejs/plugin-basic-ssl                  | 2.3.0    | MIT        |
| @vitejs/plugin-react                      | 6.3.1    | MIT        |
| aws-amplify                               | 6.22.3   | Apache-2.0 |
| aws-cdk                                   | 2.1151.0 | Apache-2.0 |
| aws-cdk-lib                               | 2.279.0  | Apache-2.0 |
| aws-sdk-client-mock                       | 4.1.0    | MIT        |
| constructs                                | 10.8.1   | Apache-2.0 |
| esbuild                                   | 0.28.2   | MIT        |
| eslint                                    | 10.17.0  | MIT        |
| globals                                   | 17.15.0  | MIT        |
| prettier                                  | 3.10.3   | MIT        |
| react                                     | 19.3.1   | MIT        |
| react-dom                                 | 19.3.1   | MIT        |
| tailwindcss                               | 4.3.5    | MIT        |
| tsx                                       | 4.23.16  | MIT        |
| typescript                                | 5.9.3    | Apache-2.0 |
| typescript-eslint                         | 8.76.0   | MIT        |
| vite                                      | 8.4.4    | MIT        |
| vitest                                    | 5.1.2    | MIT        |
| ws                                        | 8.23.4   | MIT        |
| zod                                       | 4.6.7    | MIT        |
| @types/qrcode                             | 1.5.6    | MIT        |
| qrcode                                    | 1.5.4    | MIT        |
| react-router                              | 8.5.5    | MIT        |
| zustand                                   | 5.1.0    | MIT        |
| three                                     | 0.187.0  | MIT        |
| @types/three                              | 0.187.0  | MIT        |
| lucide-react                              | 1.94.0   | ISC        |

[GeoNames](https://download.geonames.org/export/dump/) `cities1000.zip`, `countryInfo.txt` and `admin1CodesASCII.txt`, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The generated `web/src/assets/cities.bin` contains 172,450 places in 1,890,657 gzip bytes. We rounded coordinates, grouped by country and region, normalized Thenali to Tenali and shortened an overlength township name to Dysart et al. Layout tests use playwright-core (Apache-2.0). Archive extraction uses fflate 0.8.4 (MIT).

The globe uses [Natural Earth](https://www.naturalearthdata.com/) public domain 50m land polygons through world-atlas combined with GeoNames `cities1000` population-weighted night lights to bake `web/src/assets/earth-night.jpg`. The photorealistic alpine village backdrop (`web/src/assets/winter-3d.jpg`) and Douglas fir cutout (`web/src/assets/fir-3d.webp`) were generated for this project with Gemini image generation (Nano Banana) and processed locally with canvas chroma-keying.

The private film layer packages the Linux [FFmpeg](https://ffmpeg.org/) 9.0.2 executable from [imageio-ffmpeg 0.8.2](https://pypi.org/project/imageio-ffmpeg/0.8.2/). The wrapper is BSD-2-Clause. The bundled encoder is a GPL-enabled version 3 build with libx264. Native binaries are downloaded at build time and are not committed to this repository. The project generates its own score, star, snow and glass effects.

## Development assistance

Claude assisted with the initial specification. OpenAI Codex assisted with implementation, testing and documentation. Image credits are listed above.
