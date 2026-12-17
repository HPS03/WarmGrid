package grid;

import java.util.*;

final class Planner {
    record Site(String name, double lat, double lng, int need, int priority) {}
    record Load(int quantity, String volunteer, boolean delivered) {}
    record Row(Site site, int quantity, String volunteer, boolean delivered, int previous) {}
    record Plan(long version, int stock, List<Row> rows, List<String> volunteers) {}
    record Command(Long version, String action, Integer id, Integer amount, Integer priority, String volunteer) {}

    private final List<String> volunteers = List.of("Asha", "Dev", "Iqbal", "Meera", "Ravi");
    private final Map<Integer, Load> locked = new HashMap<>();
    private List<Site> sites;
    private int stock;
    private long version;
    private int[] previous;

    Planner() { reset(); }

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
        stock = 120;
        previous = new int[sites.size()];
    }

    // Reserve claimed loads, then deal one blanket at a time within each urgency tier.
    synchronized Plan read() {
        int[] qty = new int[sites.size()];
        locked.forEach((i, load) -> qty[i] = load.quantity());
        int left = stock - Arrays.stream(qty).sum();
        for (int tier = 3; tier >= 1 && left > 0; tier--) {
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
        return new Plan(version, stock, List.copyOf(rows), volunteers);
    }

    synchronized Plan apply(Command c) {
        if (c.version == null || c.version != version) throw new IllegalStateException("Stale plan");
        require(c.action != null);
        Plan before = read();
        switch (c.action) {
            case "reset" -> reset();
            case "stock" -> {
                require(c.amount != null && c.amount >= 0 && c.amount <= 10000);
                require(c.amount >= locked.values().stream().mapToInt(Load::quantity).sum());
                stock = c.amount;
            }
            case "edit", "claim", "deliver" -> {
                require(c.id != null && c.id >= 0 && c.id < sites.size());
                Row row = before.rows.get(c.id);
                Site s = row.site;
                if (c.action.equals("deliver")) {
                    require(row.volunteer != null && !row.delivered && row.volunteer.equals(c.volunteer));
                    locked.put(c.id, new Load(row.quantity, row.volunteer, true));
                } else if (locked.containsKey(c.id)) {
                    throw new IllegalStateException("Already assigned");
                } else if (c.action.equals("edit")) {
                    require(c.amount != null && c.amount >= 0 && c.amount <= 1000);
                    require(c.priority != null && c.priority >= 1 && c.priority <= 3);
                    sites.set(c.id, new Site(s.name, s.lat, s.lng, c.amount, c.priority));
                } else {
                    require(row.quantity > 0 && c.volunteer != null && volunteers.contains(c.volunteer));
                    if (locked.values().stream().anyMatch(l -> !l.delivered && l.volunteer.equals(c.volunteer)))
                        throw new IllegalStateException("Volunteer busy");
                    locked.put(c.id, new Load(row.quantity, c.volunteer, false));
                }
            }
            default -> throw new IllegalArgumentException();
        }
        previous = before.rows.stream().mapToInt(Row::quantity).toArray();
        version++;
        return read();
    }

    private static void require(boolean valid) {
        if (!valid) throw new IllegalArgumentException("Invalid plan change");
    }
}
