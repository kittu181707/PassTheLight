import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
const rows = JSON.parse(
  execFileSync(
    "aws",
    [
      "cloudformation",
      "describe-stacks",
      "--stack-name",
      "PassTheLightApp",
      "--region",
      process.env.AWS_REGION || "ap-south-1",
      "--query",
      "Stacks[0].Outputs",
      "--output",
      "json",
      "--no-cli-pager",
    ],
    { encoding: "utf8" },
  ),
);
const fields = [
  "apiUrl",
  "eventsHttpUrl",
  "eventsRealtimeUrl",
  "region",
  "eventsApiKey",
];
const config = Object.fromEntries(
  rows
    .filter((row) => fields.includes(row.OutputKey))
    .map((row) => [row.OutputKey, row.OutputValue]),
);
if (!fields.every((k) => config[k])) throw Error("Missing stack outputs");
mkdirSync("web/public", { recursive: true });
writeFileSync("web/public/config.json", JSON.stringify(config, null, 2));
console.log("Loaded", config.region, config.apiUrl);
