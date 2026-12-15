# Scheduled index update (systemd timer)

`spherex-index.timer` starts `spherex-index.service` once a week, Sunday 03:30 server time (UTC), up to 30 min random delay.
The service runs `src/utils/index/pipeline.py` in a one-off container of the `app` image, so it uses the same
code and database as the site. Only new or changed files are read (by ETag); a run that finds another run
in progress (Postgres advisory lock) logs "skipped" and exits.

These are **user** units of the deploy user (the one that owns `~/blink-comparator` and can run `docker`).

## Install (on the server, once)

```bash
mkdir -p ~/.config/systemd/user
cp ~/blink-comparator/deploy/systemd/spherex-index.{service,timer} ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now spherex-index.timer
sudo loginctl enable-linger "$USER"   # user units keep running without an SSH session
```

After changing the unit files in the repo, copy them again and run `systemctl --user daemon-reload`.

## Check

```bash
systemctl --user list-timers spherex-index.timer     # next and last run
systemctl --user status spherex-index.service        # result of the last run
journalctl --user -u spherex-index.service -n 100    # pipeline log
systemctl --user start spherex-index.service         # run now
```

Run history with counters and the last error is also in the `ingest_runs` table.
