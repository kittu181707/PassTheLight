import { App } from "aws-cdk-lib";
import { PtlStack } from "../lib/ptl-stack";
const app = new App();
new PtlStack(app, "PassTheLightApp");
app.synth();
