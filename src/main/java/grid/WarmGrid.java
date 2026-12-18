package grid;

import java.nio.file.Path;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import static org.springframework.http.HttpStatus.*;

@SpringBootApplication
@RestController
class WarmGrid {
    public static void main(String[] args) {
        SpringApplication.run(WarmGrid.class, args);
    }

    private final PlanStore planner;
    private final String storage;

    WarmGrid(@Value("${warmgrid.file:}") String path,
             @Value("${warmgrid.table:}") String table,
             @Value("${warmgrid.endpoint:}") String endpoint) {
        if (!table.isBlank()) {
            planner = new DynamoStore(table, endpoint);
            storage = endpoint.isBlank() ? "Amazon DynamoDB" : "DynamoDB Local";
        } else {
            planner = new Planner(path.isBlank() ? null : Path.of(path));
            storage = path.isBlank() ? "Memory" : "Local file";
        }
    }

    @jakarta.annotation.PreDestroy
    void close() { planner.close(); }

    @ModelAttribute
    void storageHeader(jakarta.servlet.http.HttpServletResponse response) {
        response.setHeader("X-WarmGrid-Storage", storage);
        response.setHeader("Cache-Control", "no-store");
    }

    @GetMapping("/api/plan")
    Planner.Plan plan() {
        return planner.read();
    }

    record Check(String storage, String runtime, long version, int stock, int delivered) {}

    @GetMapping("/api/check")
    Check check() {
        var snapshot = planner.read();
        int delivered = snapshot.rows().stream().filter(Planner.Row::delivered)
            .mapToInt(Planner.Row::quantity).sum();
        String runtime = System.getProperty("java.vm.vendor") + " · " +
            System.getProperty("java.vendor.version", System.getProperty("java.version"));
        return new Check(storage, runtime, snapshot.version(), snapshot.stock(), delivered);
    }

    @PostMapping("/api/plan")
    Planner.Plan change(@RequestBody Planner.Command command) {
        try {
            return planner.apply(command);
        } catch (IllegalStateException e) {
            throw new ResponseStatusException(CONFLICT, e.getMessage());
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(BAD_REQUEST, e.getMessage());
        }
    }
}
