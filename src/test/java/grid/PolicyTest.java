package grid;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import static org.junit.jupiter.api.Assertions.*;
import grid.Planner.Command;

class PolicyTest {
    private Command proportional(long v) {
        return new Command(v,"policy",null,null,null,null,"proportional",null,null);
    }

    @Test void largestRemainder() {
        var p = new Planner();
        var plan = p.apply(proportional(0));
        assertArrayEquals(new int[]{42,38,22,18,0,0},plan.rows().stream().mapToInt(Planner.Row::quantity).toArray());
        assertEquals(20,plan.rows().get(2).previous());
        assertEquals(plan,Planner.resume(plan).read());
        for (int n=0; n<=200; n++) {
            var result = p.apply(new Command((long)n+1,"stock",null,n,null,null,null,null,null));
            assertEquals(Math.min(n,180),result.rows().stream().mapToInt(Planner.Row::quantity).sum());
            assertTrue(result.rows().stream().allMatch(r->r.quantity()>=0 && r.quantity()<=r.site().need()));
        }
    }

    @Test void lockSurvivesPolicyChange() {
        var p = new Planner();
        p.apply(new Command(0L,"claim",2,null,null,"Dev",null,null,null));
        var plan = p.apply(proportional(1));
        assertEquals(20,plan.rows().get(2).quantity());
        assertEquals("Dev",plan.rows().get(2).volunteer());
        assertThrows(IllegalArgumentException.class,()->p.apply(new Command(2L,"policy",null,null,null,null,"bad",null,null)));
    }

    @Test
    @EnabledIfEnvironmentVariable(named="DYNAMO_TEST",matches="true")
    void localDynamoRoundTrip() {
        String table = "Test" + java.util.UUID.randomUUID();
        try (var a = new DynamoStore(table,"http://127.0.0.1:8000");
             var b = new DynamoStore(table,"http://127.0.0.1:8000")) {
            var first = a.apply(proportional(0));
            assertEquals(first,b.read());
            assertThrows(IllegalStateException.class,()->b.apply(proportional(0)));
            var second = b.apply(new Command(1L,"claim",2,null,null,"Dev",null,null,null));
            assertEquals(second,a.read());
        }
    }
}
