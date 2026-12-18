# Optional AWS demo deployment

The local Compose demo needs no cloud account. The CloudFormation template is an optional, separate environment. Creating the stack can cost money for EC2, public IPv4, EBS, DynamoDB and data transfer. Review your AWS billing plan before creating anything. No cloud resources are created by cloning or running Compose.

## Private demo on EC2

1. Review aws.yaml and the code at the commit you plan to run. Use a test account with a VPC and public subnet in the same region. The subnet needs outbound access to AWS, GitHub, Docker Hub, Maven Central and npm. Choose a subnet without sensitive resources.
2. In CloudFormation, create a stack from aws.yaml. Set Revision to the complete 40-character SHA from git rev-parse HEAD. Review the EC2 instance size, instance role and IAM acknowledgement before creating the stack.
3. The instance uses Amazon Linux 2023 and builds the Docker image on first boot. The role allows Session Manager and GetItem/PutItem on the stack table. No AWS keys go into the image. The security group has no inbound rules. The coordinator app has no login, so keep it private.
4. Stack creation does not check application readiness. Use Session Manager to inspect /var/log/cloud-init-output.log and run sudo docker logs warmgrid. Wait until curl http://127.0.0.1:8080/api/plan returns the demo plan.
5. Use the AWS CLI and Session Manager plugin on your machine with a profile authorized for that instance. Replace the instance ID with the stack output and select the same region.

```powershell
aws ssm start-session --target i-REPLACE --document-name AWS-StartPortForwardingSession --parameters "portNumber=8080,localPortNumber=8081"
```

Open http://127.0.0.1:8081 and confirm the Amazon DynamoDB label. Make a demo change, then inspect the table item with id current. Reload the page and confirm its version matches rev. Stop the tunnel with Ctrl+C. Use fictional data only.

## Cleanup

Delete the disposable stack after the demo. This also deletes its table and round. Confirm deletion in CloudFormation and verify that the instance, disk and table are gone. Keep the local volume if you want to retain the local round.

## Storage settings

- WARMGRID_TABLE selects DynamoDB. With no WARMGRID_ENDPOINT it expects an existing table with a string partition key named id, the AWS region and normal SDK credentials. It does not create cloud tables.
- WARMGRID_ENDPOINT is only for DynamoDB Local. It uses placeholder credentials and creates the demo table. Never set it for managed AWS.
- WARMGRID_FILE selects a local JSON snapshot when no table is set. Without either setting the planner runs in memory.
- Each backend has separate state. There is no automatic migration. One item holds one demo round with up to 100 shelters, 100 volunteers and the latest 200 events. This design targets a small demo, not production traffic.
