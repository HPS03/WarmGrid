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
        var plan = p.apply(new Command(0L,"edit",4,22,3,null,null,null,null));
        assertEquals(22,plan.rows().get(4).quantity());
        assertEquals(20,plan.rows().get(2).previous());
        assertEquals(9,plan.rows().get(2).quantity());
    }

    @Test void conservation() {
        for (long i=0; i<=200; i++) {
            var result = p.apply(new Command(i,"stock",null,(int)i,null,null,null,null,null));
            assertEquals(Math.min(180,i),result.rows().stream().mapToInt(Planner.Row::quantity).sum());
            assertTrue(result.rows().stream().allMatch(r -> r.quantity() >= 0 && r.quantity() <= r.site().need()));
        }
    }

    @Test void lockAndDeliver() {
        p.apply(new Command(0L,"claim",2,null,null,"Dev",null,null,null));
        assertThrows(IllegalArgumentException.class, () -> p.apply(new Command(1L,"stock",null,19,null,null,null,null,null)));
        assertThrows(IllegalStateException.class, () -> p.apply(new Command(1L,"claim",1,null,null,"Dev",null,null,null)));
        var result = p.apply(new Command(1L,"stock",null,20,null,null,null,null,null));
        assertEquals(20,result.rows().get(2).quantity());
        assertTrue(p.apply(new Command(2L,"deliver",2,null,null,"Dev",null,null,null)).rows().get(2).delivered());
        assertEquals(20,p.apply(new Command(3L,"stock",null,180,null,null,null,null,null)).rows().get(2).quantity());
    }

    @Test void concurrentClaims() throws Exception {
        var start = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            Callable<Integer> worker = () -> {
                start.await();
                try {
                    p.apply(new Command(0L,"claim",0,null,null,"Dev",null,null,null));
                    return 1;
                } catch (IllegalStateException conflict) { return 0; }
            };
            var a = pool.submit(worker);
            var b = pool.submit(worker);
            assertEquals(1,a.get()+b.get());
            assertEquals(1,p.read().version());
        }
    }

    @Test void persistenceAndReset(@org.junit.jupiter.api.io.TempDir java.nio.file.Path dir) {
        var file = dir.resolve("plan.json");
        var app = new Planner(file);
        app.apply(new Command(0L,"addSite",null,50,3,null,"West Hall",26.22,78.19));
        app.apply(new Command(1L,"donate",null,15,null,null,"School",null,null));
        app.apply(new Command(2L,"addVolunteer",null,null,null,null,"Nina",null,null));
        app.apply(new Command(3L,"duty",null,null,null,"Dev",null,null,null));
        var saved = app.apply(new Command(4L,"claim",6,null,null,"Nina",null,null,null));
        assertEquals(135,saved.stock());
        assertEquals(50,saved.rows().get(6).quantity());
        var reopened = new Planner(file);
        assertEquals(saved,reopened.read());
        var reset = reopened.apply(new Command(5L,"reset",null,null,null,null,null,null,null));
        assertEquals(6,reset.rows().size());
        assertEquals(1,reset.history().size());
        assertEquals(reset,new Planner(file).read());
    }

    @Test void invalidUpdatesDoNotChangePlan() {
        var before = p.apply(new Command(0L,"duty",null,null,null,"Dev",null,null,null));
        assertThrows(IllegalArgumentException.class,()->p.apply(new Command(1L,"claim",0,null,null,"Dev",null,null,null)));
        assertThrows(IllegalArgumentException.class,()->p.apply(new Command(1L,"donate",null,-1,null,null,"Team",null,null)));
        assertThrows(IllegalArgumentException.class,()->p.apply(new Command(1L,"addVolunteer",null,null,null,null," dev ",null,null)));
        assertThrows(IllegalArgumentException.class,()->p.apply(new Command(1L,"addSite",null,1,3,null,"X",200.0,0.0)));
        assertEquals(before,p.read());
    }

    @Test void failedWriteRollsBack(@org.junit.jupiter.api.io.TempDir java.nio.file.Path dir) throws Exception {
        var app = new Planner(dir.resolve("plan.json"));
        var before = app.read();
        java.nio.file.Files.createDirectory(dir.resolve("plan.json.tmp"));
        assertThrows(java.io.UncheckedIOException.class,()->app.apply(new Command(0L,"stock",null,75,null,null,null,null,null)));
        assertEquals(before,app.read());
    }
}
