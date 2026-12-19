import { spawnSync } from "node:child_process";
import { EventApi, ChannelNamespace } from "aws-cdk-lib/aws-appsync";
const fail = (message) => {
  console.error(message);
  process.exitCode = 1;
};
const [major, minor] = process.versions.node.split(".").map(Number);
console.log("Node", process.version, process.arch);
if (major < 22 || (major === 22 && minor < 13))
  fail("Use Node 22.13+ or Node 24 LTS.");
for (const [name, construct] of Object.entries({
  EventApi,
  ChannelNamespace,
})) {
  if (typeof construct === "function") console.log("CDK", name, "OK");
  else fail("Missing CDK construct: " + name);
}
const profile =
  process.env.AWS_PROFILE || process.env.AWS_DEFAULT_PROFILE || "default";
const region =
  process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "ap-south-1";
console.log("Profile", profile, "Region", region);
const result = spawnSync(
  "aws",
  [
    "sts",
    "get-caller-identity",
    "--region",
    region,
    "--output",
    "json",
    "--no-cli-pager",
  ],
  {
    encoding: "utf8",
    timeout: 30000,
    env: { ...process.env, AWS_MAX_ATTEMPTS: "1" },
  },
);
if (result.error) fail("AWS CLI failed: " + result.error.message);
else if (result.status !== 0)
  fail(
    result.stderr.trim() +
      "\nConfigure an AWS CLI profile or refresh your SSO session.",
  );
else {
  const { Account } = JSON.parse(result.stdout);
  if (Account) console.log("AWS account", Account);
  else fail("STS did not return an account ID.");
}
