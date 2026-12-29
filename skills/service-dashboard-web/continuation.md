# Dashboard web continuation

The initial source import was compared byte-for-byte with all ten assets on the live custom domain. The public runtime source is preserved in commit `f37b0e9e8b568f49c3295ae497beac3c1e161cda`. The documentation screenshots exercise the real interface with fictional projects.

The selector renders newly discovered boards from the feed. Data sources explains the discovery interval and how to include repository releases. Tests cover empty or previously unknown products, counting rules, the shared milestone roadmap and the HTTP asset boundary. [Portfolio discovery](https://github.com/theharithsa/project-atlas/issues/5) For layout work, run the local preview and follow the sprint, backlog and roadmap paths at desktop and phone widths. [Import issue and linked PR](https://github.com/theharithsa/project-atlas/issues/1) · [Testing](../../docs/testing.md)

Data sources shows the typed shared owner list and links to the GitHub settings editor. History shows closed board issues across all sprints, including unscheduled and parent issues. Check that an issue on two boards has one row with both memberships, that real closure dates sort correctly, and that sprint state filters and History work at narrow widths. [Guide](../../docs/handbook.md)

Version 0.4.0 adds a personal portfolio alongside the shared default. Test save, reload, switch, clear and recovery from an unavailable owner. Verify that data returned after a mode switch cannot enter the new view. [Personal portfolios](https://github.com/theharithsa/project-atlas/issues/10)

Version 0.5.0 shares a temporary personal route and adds four delivery tiles and two commit streak scopes. Verify the share, reload and return journey, seven-day History and both calendars against source data. [Sharing](https://github.com/theharithsa/project-atlas/issues/12) · [Metrics and activity](https://github.com/theharithsa/project-atlas/issues/13)

[React renderer review](https://github.com/theharithsa/project-atlas/pull/48) checked personal portfolio submission, sprint search and sharing in Chrome and WebKit. Keep the native form and badge checks in the next renderer update.

Version 0.6.0 offers four-week through five-year ranges, commit and contribution totals, and a month-to-day drilldown. Check the leap day, range changes and a linked developer view. [History issue](https://github.com/theharithsa/project-atlas/issues/15)

Exercise lifetime contributions on both a short and a five-year view, then switch developers. Check the join date, partial-year progress, mobile wrapping and shared links. [Lifetime issue](https://github.com/theharithsa/project-atlas/issues/17)

Version 0.8.0 adds the dark Astryx workspace, Atlas logo and motion, and a dedicated Activity route. Legacy Overview activity URLs map to the same range and month. Check keyboard movement, source coverage, narrow-screen navigation and the typography on all routes. [Redesign issue](https://github.com/theharithsa/project-atlas/issues/19)

[Astryx 0.7.26](https://github.com/theharithsa/project-atlas/pull/46) changed only the compiled CSS and static control templates in Hosting output. Desktop Chrome and phone-width WebKit passed owner entry, sprint search and sharing. Repeat those checks on the next paired upgrade.

When replacing brand artwork, change the asset URL in the page shell, opening and navigation header together. Check a returning browser as well as a fresh tab. [Logo release fix](https://github.com/theharithsa/project-atlas/issues/21)

Version 0.9.0 adds the overview timeframe, darker dropdown menus and a 3.1-second opening. Verify the same closure and release dates on the detail pages. Check newly discovered boards and deduplicated repositories against the counts in the heading. [Timeframe issue](https://github.com/theharithsa/project-atlas/issues/23)

Version 0.10.0 adds System, Light and Dark and a workload terrain derived from each board’s open leaf issues. Check both appearances during loading and on every route, navigate beyond the first six boards, rotate the map, and follow its board link with the selected timeframe. [Design issue](https://github.com/theharithsa/project-atlas/issues/25)

[Space Grotesk 5.3.1](https://github.com/theharithsa/project-atlas/pull/47) preserved the self-hosted font bytes. The overview and share dialog fit 1280 px and 375 px layouts in browser checks. Recheck heading wrapping when the face changes.

Version 0.10.1 carries the map design through a cold board read. Hold the first API response to verify the empty survey sheet and usable appearance controls, then return success and a retryable failure in separate runs. [Loading view](https://github.com/theharithsa/project-atlas/issues/27)

Version 0.10.2 aligns native selects, text fields and their icons on a 44px control. Verify both appearances, long option names, the keyboard menu, search, developer and owner entry, and sharing at desktop and phone widths. [Controls issue](https://github.com/theharithsa/project-atlas/issues/29)

[JetBrains Mono 5.3.1](https://github.com/theharithsa/project-atlas/pull/44) kept the staged font and notices byte-identical. Chrome and WebKit loaded both local faces. On the next change, compare the compiled files and verify field alignment at 375 px.

For 0.11.0, open Work with All products, select two boards that reuse a sprint ID, then switch product and navigate Back. Check the desktop inspector and the phone return link. Compare planned milestones with the latest published tags. [Navigation issue](https://github.com/theharithsa/project-atlas/issues/31)

The desktop and phone walkthrough for v0.11.0 includes board-scoped sprint selection, shared links and release provenance. Use it as the baseline for the current navigation. [Merged PR and production verification](https://github.com/theharithsa/project-atlas/pull/32#issuecomment-7122669489)

For v0.12.0, verify a closed sprint link from My portfolio, a missing product and a nested unknown path. Check that the link preserves search and state, the dashboard offers recovery without displaying unrelated totals, and the host retains HTTP 404. Check guide anchors and no-script navigation on narrow screens.

The [v0.12.1 candidate](https://github.com/theharithsa/project-atlas/issues/51) preserves the public routes and settings. Chrome desktop and narrow WebKit exercised post-upgrade sprint search and portfolio sharing locally. Check the published release link and shared sprint on the custom domain after deployment.

[Repository insights](https://github.com/theharithsa/project-atlas/issues/53) uses the existing public portfolio feed. On the next change, replay the [chart walkthrough](../../docs/testing.md#repository-insights) with one issue on two boards and a closed unmerged PR. Change the timeframe for each measure and reconcile the two trend series with the repository totals. Inspect keyboard tooltips on a daily and monthly series. Verify that a historical custom week stays fixed across refresh and sharing. Replay a single day, invalid range recovery and a switch back to rolling dates. Switch the product and reopen a linked view to check that the selected repository stays in scope.

[Delivery views](https://github.com/theharithsa/project-atlas/issues/55) · Exercise a fixed-date build link with a failed run and a single workflow. Switch between a mobile path and a pre-production path, inspect the stage evidence and check the narrow menu. Verify a duplicate repository across project rows and one portfolio total. [Walkthrough](../../docs/testing.md#delivery-and-builds)

For [release tracking](https://github.com/theharithsa/project-atlas/issues/62), exercise one board with pre-releases only and one with multiple repositories. Check undated completed milestones, missing counterpart links, date boundaries, same-repository comparisons, mobile filter access, keyboard disclosure focus, SDLC and the Overview activity strip. Never infer an app-store stage from a stable tag.
