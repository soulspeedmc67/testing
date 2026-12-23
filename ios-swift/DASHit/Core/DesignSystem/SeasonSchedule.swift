enum SeasonSchedule {
    static func current(active: String, scheduled: String?, start: Int64, end: Int64, now: Int64) -> String {
        guard start <= now, now < end, let scheduled,
              ["Classic", "Christmas", "Eid"].contains(scheduled) else { return active }
        return scheduled
    }
}
