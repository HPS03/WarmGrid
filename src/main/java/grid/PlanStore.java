package grid;

interface PlanStore extends AutoCloseable {
    Planner.Plan read();
    Planner.Plan apply(Planner.Command command);
    default void close() {}
}
