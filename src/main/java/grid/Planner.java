package grid;

import java.util.*;
import java.time.Instant;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.*;
import com.fasterxml.jackson.databind.ObjectMapper;

final class Planner implements PlanStore {
    record Site(String name, double lat, double lng, int need, int priority) {}
    record Load(int quantity, String volunteer, boolean delivered) {}
    record Row(Site site, int quantity, String volunteer, boolean delivered, int previous) {}
    record Event(long version, String time, String action, String detail, int change) {}
    record Plan(long version, int stock, List<Row> rows, List<String> volunteers,
                Set<String> offDuty, List<Event> history, boolean proportional) {}
    record Command(Long version, String action, Integer id, Integer amount, Integer priority,
                   String volunteer, String name, Double lat, Double lng) {}

    private static final ObjectMapper JSON = new ObjectMapper();
    private final Path file;
    private final List<Event> history = new ArrayList<>();
    private final Set<String> offDuty = new HashSet<>();
    private final List<String> volunteers = new ArrayList<>();
    private final Map<Integer, Load> locked = new HashMap<>();
    private List<Site> sites;
    private int stock;
    private boolean proportional;
    private long version;
    private int[] previous;

    Planner() { this(null); }

    Planner(Path file) {
        this.file = file;
        if (file == null || Files.notExists(file)) {
            reset();
            return;
        }
        try {
            restore(JSON.readValue(file.toFile(), Plan.class));
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot load saved plan", e);
        }
    }

    static Planner resume(Plan plan) {
        Planner copy = new Planner();
        copy.restore(plan);
        return copy;
    }

    private void restore(Plan plan) {
        proportional = plan.proportional;
        version = plan.version;
        stock = plan.stock;
        sites = new ArrayList<>();
        locked.clear();
        volunteers.clear();
        volunteers.addAll(plan.volunteers);
        offDuty.clear();
        offDuty.addAll(plan.offDuty);
        history.clear();
        history.addAll(plan.history);
        previous = new int[plan.rows.size()];
        for (Row row : plan.rows) {
            int i = sites.size();
            sites.add(row.site);
            previous[i] = row.previous;
            if (row.volunteer != null) locked.put(i, new Load(row.quantity, row.volunteer, row.delivered));
        }
    }

    private void save(Plan next, Plan before) {
        if (file == null) return;
        try {
            Files.createDirectories(file.toAbsolutePath().getParent());
            Path temp = file.resolveSibling(file.getFileName() + ".tmp");
            JSON.writeValue(temp.toFile(), next);
            Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException e) {
            restore(before);
            throw new UncheckedIOException("Could not save plan", e);
        }
    }

    private void reset() {
        sites = new ArrayList<>(List.of(
            new Site("Morar Hall", 26.221, 78.228, 42, 3),
            new Site("Lashkar Centre", 26.195, 78.153, 38, 3),
            new Site("Hazira House", 26.248, 78.173, 32, 2),
            new Site("City Gate", 26.215, 78.175, 26, 2),
            new Site("Thatipur Hall", 26.212, 78.207, 22, 1),
            new Site("Sikandar Camp", 26.245, 78.208, 20, 1)
        ));
        locked.clear();
        history.clear();
        volunteers.clear();
        volunteers.addAll(List.of("Asha", "Dev", "Iqbal", "Meera", "Ravi"));
        offDuty.clear();
        stock = 120;
        proportional = false;
        previous = new int[sites.size()];
    }

    // Hamilton apportionment within a tier. Break equal remainders by registration order.
    private int splitByNeed(int tier, int left, int[] qty) {
        List<Integer> eligible = new ArrayList<>();
        int demand = 0;
        for (int i = 0; i < sites.size(); i++) {
            Site site = sites.get(i);
            if (site.priority != tier || site.need == 0 || locked.containsKey(i)) continue;
            eligible.add(i);
            demand += site.need;
        }
        if (demand == 0) return left;
        int budget = Math.min(left, demand);
        int remaining = budget;
        int[] remainder = new int[qty.length];
        for (int i : eligible) {
            int numerator = budget * sites.get(i).need;
            qty[i] = numerator / demand;
            remainder[i] = numerator % demand;
            remaining -= qty[i];
        }
        eligible.sort(Comparator.comparingInt((Integer i) -> remainder[i]).reversed());
        for (int i = 0; i < remaining; i++) qty[eligible.get(i)]++;
        return left - budget;
    }

    // Both policies reserve dispatched loads before processing urgency tiers.
    public synchronized Plan read() {
        int[] qty = new int[sites.size()];
        locked.forEach((i, load) -> qty[i] = load.quantity());
        int left = stock - Arrays.stream(qty).sum();
        for (int tier = 3; tier >= 1 && left > 0; tier--) {
            if (proportional) {
                left = splitByNeed(tier, left, qty);
                continue;
            }
            boolean changed;
            do {
                changed = false;
                for (int i = 0; i < sites.size() && left > 0; i++) {
                    Site s = sites.get(i);
                    if (s.priority() != tier || locked.containsKey(i) || qty[i] >= s.need()) continue;
                    qty[i]++;
                    left--;
                    changed = true;
                }
            } while (changed && left > 0);
        }
        List<Row> rows = new ArrayList<>();
        for (int i = 0; i < sites.size(); i++) {
            Load load = locked.getOrDefault(i, new Load(qty[i], null, false));
            rows.add(new Row(sites.get(i), qty[i], load.volunteer(), load.delivered(),
                version == 0 ? qty[i] : previous[i]));
        }
        return new Plan(version, stock, List.copyOf(rows), List.copyOf(volunteers), Set.copyOf(offDuty), List.copyOf(history), proportional);
    }

    public synchronized Plan apply(Command c) {
        if (c.version == null || c.version != version) throw new IllegalStateException("Stale plan");
        require(c.action != null);
        Plan before = read();
        String detail;
        switch (c.action) {
            case "reset" -> {
                reset();
                detail = "Restored the sample round";
            }
            case "policy" -> {
                require("equal".equals(c.name) || "proportional".equals(c.name));
                proportional = "proportional".equals(c.name);
                detail = proportional ? "Split each priority tier by requested quantity" : "Split each priority tier equally";
            }
            case "addSite" -> {
                String name = clean(c.name);
                require(sites.size() < 100 && sites.stream().noneMatch(s -> name.equalsIgnoreCase(s.name)));
                require(c.lat != null && c.lng != null && Math.abs(c.lat) <= 85 && Math.abs(c.lng) <= 180);
                require(c.amount != null && c.amount > 0 && c.amount <= 1000);
                require(c.priority != null && c.priority >= 1 && c.priority <= 3);
                sites.add(new Site(name, c.lat, c.lng, c.amount, c.priority));
                detail = name + " requested " + c.amount + " blankets";
            }
            case "addVolunteer" -> {
                String name = clean(c.name);
                require(volunteers.size() < 100 && volunteers.stream().noneMatch(name::equalsIgnoreCase));
                volunteers.add(name);
                detail = name + " joined the team";
            }
            case "duty" -> {
                require(c.volunteer != null && volunteers.contains(c.volunteer));
                require(locked.values().stream().noneMatch(l -> !l.delivered && l.volunteer.equals(c.volunteer)));
                if (!offDuty.remove(c.volunteer)) offDuty.add(c.volunteer);
                detail = c.volunteer + (offDuty.contains(c.volunteer) ? " went off duty" : " is available");
            }
            case "donate" -> {
                require(c.amount != null && c.amount > 0 && c.amount <= 10000 - stock);
                String donor = clean(c.name);
                stock += c.amount;
                detail = donor + " donated " + c.amount + " blankets";
            }
            case "stock" -> {
                require(c.amount != null && c.amount >= 0 && c.amount <= 10000);
                require(c.amount >= locked.values().stream().mapToInt(Load::quantity).sum());
                detail = "Updated stock from " + stock + " to " + c.amount;
                stock = c.amount;
            }
            case "edit", "claim", "deliver" -> {
                require(c.id != null && c.id >= 0 && c.id < sites.size());
                Row row = before.rows.get(c.id);
                Site s = row.site;
                if (c.action.equals("deliver")) {
                    require(row.volunteer != null && !row.delivered && row.volunteer.equals(c.volunteer));
                    detail = row.volunteer + " delivered " + row.quantity + " to " + s.name;
                    locked.put(c.id, new Load(row.quantity, row.volunteer, true));
                } else if (locked.containsKey(c.id)) {
                    throw new IllegalStateException("Already assigned");
                } else if (c.action.equals("edit")) {
                    require(c.amount != null && c.amount >= 0 && c.amount <= 1000);
                    require(c.priority != null && c.priority >= 1 && c.priority <= 3);
                    detail = s.name + " requested " + c.amount + " blankets at priority " + c.priority;
                    sites.set(c.id, new Site(s.name, s.lat, s.lng, c.amount, c.priority));
                } else {
                    require(row.quantity > 0 && c.volunteer != null && volunteers.contains(c.volunteer));
                    require(!offDuty.contains(c.volunteer));
                    detail = c.volunteer + " took " + row.quantity + " blankets for " + s.name;
                    if (locked.values().stream().anyMatch(l -> !l.delivered && l.volunteer.equals(c.volunteer)))
                        throw new IllegalStateException("Volunteer busy");
                    locked.put(c.id, new Load(row.quantity, c.volunteer, false));
                }
            }
            default -> throw new IllegalArgumentException();
        }
        if (c.action.equals("reset")) {
            previous = read().rows.stream().mapToInt(Row::quantity).toArray();
        } else if (List.of("stock","donate","edit","addSite","policy").contains(c.action)) {
            previous = Arrays.copyOf(before.rows.stream().mapToInt(Row::quantity).toArray(), sites.size());
        } else if (version == 0) {
            previous = before.rows.stream().mapToInt(Row::quantity).toArray();
        }
        version++;
        history.addFirst(new Event(version, Instant.now().toString(), c.action, detail, stock - before.stock));
        if (history.size() > 200) history.removeLast();
        Plan next = read();
        save(next, before);
        return next;
    }

    private static String clean(String name) {
        require(name != null && !name.isBlank() && name.length() <= 48);
        return name.strip().replaceAll("\\s+", " ");
    }

    private static void require(boolean valid) {
        if (!valid) throw new IllegalArgumentException("Invalid plan change");
    }
}
