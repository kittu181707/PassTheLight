# After judging

No automatic removal is scheduled. Confirm the results have been announced and the team no longer needs the live URL before deleting resources. Export any wanted memories with permission first.

1. Check the AWS account and ap-south-1 region. Review the resources in PassTheLightApp and the rolled-back PassTheLight stack. Record their bucket names before removing stacks.
2. With explicit approval, remove only the project stacks. The main table is configured for destruction. Do not delete the shared CDKToolkit bootstrap stack.
3. Inspect retained site and media buckets from both attempts. With approval, remove leftover objects, versions and buckets after verifying ownership. Media objects have a seven-day lifecycle. Inspect associated log groups and deployment assets separately.
4. Verify stack status, API and AppSync removal, retained resources and the next billing update. The bootstrap roles and staging bucket may support other projects.
