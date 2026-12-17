package grid;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import java.util.concurrent.*;
import grid.Planner.Command;

class PlannerTest {
    final Planner p = new Planner();

    @Test void allocation() {
        var rows = p.read().rows();
        assertArrayEquals(new int[]{42,38,20,20,0,0}, rows.stream().mapToInt(Planner.Row::quantity).toArray());
        var plan = p.apply(new Command(0L,"edit",4,22,3,null));
        assertEquals(22,plan.rows().get(4).quantity());
        assertEquals(20,plan.rows().get(2).previous());
        assertEquals(9,plan.rows().get(2).quantity());
    }

    @Test void conservation() {
        for (long i=0; i<=200; i++) {
            var result = p.apply(new Command(i,"stock",null,(int)i,null,null));
            assertEquals(Math.min(180,i),result.rows().stream().mapToInt(Planner.Row::quantity).sum());
            assertTrue(result.rows().stream().allMatch(r -> r.quantity() >= 0 && r.quantity() <= r.site().need()));
        }
    }

    @Test void lockAndDeliver() {
        p.apply(new Command(0L,"claim",2,null,null,"Dev"));
        assertThrows(IllegalArgumentException.class, () -> p.apply(new Command(1L,"stock",null,19,null,null)));
        assertThrows(IllegalStateException.class, () -> p.apply(new Command(1L,"claim",1,null,null,"Dev")));
        var result = p.apply(new Command(1L,"stock",null,20,null,null));
        assertEquals(20,result.rows().get(2).quantity());
        assertTrue(p.apply(new Command(2L,"deliver",2,null,null,"Dev")).rows().get(2).delivered());
        assertEquals(20,p.apply(new Command(3L,"stock",null,180,null,null)).rows().get(2).quantity());
    }

    @Test void concurrentClaims() throws Exception {
        var start = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            Callable<Integer> worker = () -> {
                start.await();
                try {
                    p.apply(new Command(0L,"claim",0,null,null,"Dev"));
                    return 1;
                } catch (IllegalStateException conflict) { return 0; }
            };
            var a = pool.submit(worker);
            var b = pool.submit(worker);
            assertEquals(1,a.get()+b.get());
            assertEquals(1,p.read().version());
        }
    }
}
