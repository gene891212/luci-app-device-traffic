# Changelog

## 1.0.1 — 2026-11-29

- Preserve spaces in protocol names when flushing historical samples.
- Identify historical record types by their source files, preventing protocol rows from being mistaken for discarded samples.
- Recover protocol names split by earlier versions while reading existing history, without rewriting the stored data.
- Add regression coverage for protocol aggregation, legacy history, filters and genuine discarded samples.

## 1.0.0 — 2026-11-22

- First Device Traffic release, derived from luci-app-nlbw-history 1.1.0.
- Live-first navigation, one-second polling, MB/s defaults and 24-hour time labels.
- Host/IPv4/MAC tables, sortable 24h Usage and smooth line/area charts.
- Faster startup and responsive chart/table presentation using the existing LuCI theme.
- Preserve nlbwmon historical accounting, existing runtime/config/data paths and browser preferences.
- Include local-custom migration with backups and historical-data verification.
