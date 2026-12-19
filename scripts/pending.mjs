const task = process.argv[2];
console.error(
  task +
    " is unavailable until " +
    (task === "race-test" ? "P2" : "P1") +
    ". P0 creates no AWS resources.",
);
process.exitCode = 1;
