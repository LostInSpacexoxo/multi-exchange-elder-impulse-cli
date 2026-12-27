if (process.env.RUN_LIVE_TESTS !== '1') {
  console.log('SKIP live reads require RUN_LIVE_TESTS=1');
} else {
  const { compareVenues } = await import('../dist/index.js');
  const { closedAt, results } = await compareVenues();
  for (const result of results) {
    if ('error' in result) {
      console.log(`FAIL ${result.venue} ${result.instrument} ${closedAt} ${result.error}`);
      process.exitCode = 1;
    } else {
      console.log(`PASS ${result.venue} ${result.instrument} ${closedAt} ${result.color} close=${result.close} candles=${result.candles}`);
    }
  }
}
