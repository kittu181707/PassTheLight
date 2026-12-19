import {
  Stack,
  ArnFormat,
  Size,
  aws_stepfunctions as sfn,
  aws_stepfunctions_tasks as tasks,
  CfnOutput,
  Duration,
  Expiration,
  RemovalPolicy,
  aws_appsync as appsync,
  aws_apigatewayv2 as gateway,
  aws_cloudfront as cdn,
  aws_dynamodb as db,
  aws_s3 as s3,
  aws_s3_deployment as deploy,
  aws_lambda as lambda,
  aws_iam as iam,
  aws_scheduler as scheduler,
} from "aws-cdk-lib";
import { S3BucketOrigin } from "aws-cdk-lib/aws-cloudfront-origins";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import type { Construct } from "constructs";
import { resolve } from "node:path";
export class PtlStack extends Stack {
  constructor(scope: Construct, id: string) {
    super(scope, id);
    const table = new db.Table(this, "Main", {
      tableName: "ptl-main",
      partitionKey: { name: "pk", type: db.AttributeType.STRING },
      sortKey: { name: "sk", type: db.AttributeType.STRING },
      timeToLiveAttribute: "ttl",
      billingMode: db.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.DESTROY,
    });
    const privateBucket = {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
    };
    const media = new s3.Bucket(this, "Media", {
      ...privateBucket,
      lifecycleRules: [{ expiration: Duration.days(7) }],
      cors: [
        {
          allowedOrigins: ["*"],
          allowedMethods: [s3.HttpMethods.GET, s3.HttpMethods.POST],
          allowedHeaders: ["*"],
        },
      ],
    });
    const { API_KEY, IAM } = appsync.AppSyncAuthorizationType;
    const events = new appsync.EventApi(this, "Events", {
      apiName: "PassTheLight",
      authorizationConfig: {
        authProviders: [
          {
            authorizationType: API_KEY,
            apiKeyConfig: {
              name: "Browser",
              expires: Expiration.after(Duration.days(90)),
            },
          },
          { authorizationType: IAM },
        ],
        connectionAuthModeTypes: [API_KEY],
        defaultSubscribeAuthModeTypes: [API_KEY],
        defaultPublishAuthModeTypes: [IAM],
      },
    });
    const ns = events.addChannelNamespace("circle", {
      channelNamespaceName: "circle",
      code: appsync.Code.fromInline(`import { util } from '@aws-appsync/utils';
export function onSubscribe(ctx) {
  if(ctx.info.channel.path.includes('*')) util.unauthorized();
}`),
    });
    const eventsHttpUrl = "https://" + events.httpDns + "/event";
    const eventsRealtimeUrl = "wss://" + events.realtimeDns + "/event/realtime";
    const fn = new NodejsFunction(this, "ApiFunction", {
      entry: resolve("../services/api/src/handler.ts"),
      runtime: lambda.Runtime.NODEJS_24_X,
      memorySize: 512,
      timeout: Duration.seconds(10),
      loggingFormat: lambda.LoggingFormat.JSON,
      bundling: { minify: true, bundleAwsSDK: true },
      environment: {
        TABLE_NAME: table.tableName,
        MEDIA_BUCKET: media.bucketName,
        EVENTS_HTTP_ENDPOINT: eventsHttpUrl,
        EVENTS_NAMESPACE: "circle",
        STAGE: this.node.tryGetContext("stage") === "dev" ? "dev" : "prod",
      },
    });
    const layer = new lambda.LayerVersion(this, "FilmTools", {
      code: lambda.Code.fromAsset(resolve("../services/api/dist/film-layer")),
      compatibleArchitectures: [lambda.Architecture.X86_64],
      compatibleRuntimes: [lambda.Runtime.NODEJS_24_X],
    });
    const renderer = new NodejsFunction(this, "FilmRenderer", {
      entry: resolve("../services/api/src/film/render.ts"),
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.X86_64,
      layers: [layer],
      memorySize: 3008,
      ephemeralStorageSize: Size.mebibytes(1536),
      timeout: Duration.minutes(6),
      bundling: {
        minify: true,
        bundleAwsSDK: true,
        externalModules: ["@napi-rs/canvas"],
      },
      environment: {
        TABLE_NAME: table.tableName,
        MEDIA_BUCKET: media.bucketName,
      },
    });
    table.grantReadData(renderer);
    table.grant(renderer, "dynamodb:UpdateItem");
    ns.grantPublish(renderer);
    renderer.addEnvironment("EVENTS_HTTP_ENDPOINT", eventsHttpUrl);
    media.grantRead(renderer, "c/*");
    media.grantPut(renderer, "reels/*");
    const task = new tasks.LambdaInvoke(this, "Make keepsake", {
      lambdaFunction: renderer,
      payloadResponseOnly: true,
      retryOnServiceExceptions: false,
    });
    const machine = new sfn.StateMachine(this, "FilmWorkflow", {
      definitionBody: sfn.DefinitionBody.fromChainable(
        new sfn.Wait(this, "Wait for ignition", {
          time: sfn.WaitTime.duration(Duration.seconds(5)),
        }).next(task),
      ),
      timeout: Duration.minutes(7),
      stateMachineType: sfn.StateMachineType.STANDARD,
    });
    machine.grantStartExecution(fn);
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["states:DescribeExecution"],
        resources: [
          this.formatArn({
            service: "states",
            resource: "execution",
            resourceName: machine.stateMachineName + ":*",
            arnFormat: ArnFormat.COLON_RESOURCE_NAME,
          }),
        ],
      }),
    );
    fn.addEnvironment("FILM_MACHINE", machine.stateMachineArn);
    const group = new scheduler.CfnScheduleGroup(this, "LightingGroup");
    const role = new iam.Role(this, "LightingInvoker", {
      assumedBy: new iam.ServicePrincipal("scheduler.amazonaws.com", {
        conditions: {
          StringEquals: { "aws:SourceAccount": this.account },
          ArnEquals: { "aws:SourceArn": group.attrArn },
        },
      }),
    });
    fn.grantInvoke(role);
    fn.addEnvironment("LIGHT_GROUP", group.ref);
    fn.addEnvironment("LIGHT_ROLE", role.roleArn);
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["scheduler:CreateSchedule"],
        resources: [
          this.formatArn({
            service: "scheduler",
            resource: "schedule",
            resourceName: group.ref + "/light-*",
          }),
        ],
      }),
    );
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["iam:PassRole"],
        resources: [role.roleArn],
        conditions: {
          StringEquals: { "iam:PassedToService": "scheduler.amazonaws.com" },
        },
      }),
    );
    table.grantReadWriteData(fn);
    media.grantReadWrite(fn);
    ns.grantPublish(fn);
    const api = new gateway.HttpApi(this, "Http", {
      defaultIntegration: new HttpLambdaIntegration("Handler", fn),
      corsPreflight: {
        allowOrigins: ["*"],
        allowMethods: [
          gateway.CorsHttpMethod.GET,
          gateway.CorsHttpMethod.POST,
          gateway.CorsHttpMethod.OPTIONS,
        ],
        allowHeaders: ["authorization", "content-type"],
      },
    });
    const stage = api.defaultStage!.node.defaultChild as gateway.CfnStage;
    stage.defaultRouteSettings = {
      throttlingRateLimit: 20,
      throttlingBurstLimit: 50,
    };
    const site = new s3.Bucket(this, "Site", privateBucket);
    const useCdn = this.node.tryGetContext("cloudfront") === "true";
    if (!useCdn) {
      site.grantRead(fn);
      fn.addEnvironment("SITE_BUCKET", site.bucketName);
    }
    const distribution = useCdn
      ? new cdn.Distribution(this, "Website", {
          defaultRootObject: "index.html",
          defaultBehavior: {
            origin: S3BucketOrigin.withOriginAccessControl(site),
            viewerProtocolPolicy: cdn.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          },
          errorResponses: [403, 404].map((httpStatus) => ({
            httpStatus,
            responseHttpStatus: 200,
            responsePagePath: "/index.html",
            ttl: Duration.seconds(0),
          })),
        })
      : undefined;
    const config = {
      apiUrl: api.apiEndpoint,
      eventsHttpUrl,
      eventsRealtimeUrl,
      region: this.region,
      eventsApiKey: events.apiKeys.Browser!.attrApiKey,
    };
    new deploy.BucketDeployment(this, "Assets", {
      sources: [
        deploy.Source.asset(resolve("../web/dist"), {
          exclude: ["config.json"],
        }),
        deploy.Source.jsonData("config.json", config),
      ],
      destinationBucket: site,
      distribution,
      distributionPaths: distribution ? ["/*"] : undefined,
    });
    for (const [key, value] of Object.entries({
      ...config,
      siteUrl: distribution
        ? "https://" + distribution.distributionDomainName
        : api.apiEndpoint,
    }))
      new CfnOutput(this, key, { value });
  }
}
