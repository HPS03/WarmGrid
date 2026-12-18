package grid;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.util.Map;
import software.amazon.awssdk.auth.credentials.*;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.*;

final class DynamoStore implements PlanStore {
    private final DynamoDbClient db;
    private final String table;
    private final ObjectMapper json = new ObjectMapper();
    private static final Map<String,AttributeValue> KEY = Map.of("id", AttributeValue.fromS("current"));

    DynamoStore(String table, String localEndpoint) {
        this.table = table;
        var builder = DynamoDbClient.builder();
        if (!localEndpoint.isBlank()) {
            // Only local mode creates tables. Never send real credentials to a custom endpoint.
            builder.endpointOverride(URI.create(localEndpoint))
                .region(Region.AP_SOUTH_1)
                .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create("demo", "local")));
        }
        db = builder.build();
        if (!localEndpoint.isBlank()) createLocalTable();
    }

    private void createLocalTable() {
        try {
            db.createTable(b -> b.tableName(table)
                .keySchema(KeySchemaElement.builder().attributeName("id").keyType(KeyType.HASH).build())
                .attributeDefinitions(AttributeDefinition.builder().attributeName("id")
                    .attributeType(ScalarAttributeType.S).build())
                .billingMode(BillingMode.PAY_PER_REQUEST));
        } catch (ResourceInUseException exists) {
            // An earlier run already initialized the local volume.
        }
    }

    public Planner.Plan read() {
        var data = db.getItem(b -> b.tableName(table).key(KEY).consistentRead(true)).item();
        if (data.isEmpty()) return new Planner().read();
        try {
            return json.readValue(data.get("payload").s(), Planner.Plan.class);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot read stored plan", e);
        }
    }

    public Planner.Plan apply(Planner.Command command) {
        Planner.Plan before = read();
        Planner.Plan next = Planner.resume(before).apply(command);
        try {
            var item = Map.of("id", KEY.get("id"),
                "rev", AttributeValue.fromN(Long.toString(next.version())),
                "payload", AttributeValue.fromS(json.writeValueAsString(next)));
            var request = PutItemRequest.builder().tableName(table).item(item);
            if (before.version() == 0) {
                request.conditionExpression("attribute_not_exists(id)");
            } else {
                request.conditionExpression("rev = :expected")
                    .expressionAttributeValues(Map.of(":expected", AttributeValue.fromN(Long.toString(before.version()))));
            }
            db.putItem(request.build());
            return next;
        } catch (ConditionalCheckFailedException conflict) {
            throw new IllegalStateException("Plan changed concurrently", conflict);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize plan", e);
        }
    }

    public void close() { db.close(); }
}
