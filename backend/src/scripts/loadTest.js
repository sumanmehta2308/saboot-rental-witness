import autocannon from 'autocannon';

const TARGET_URL =
  process.env.BENCH_URL || 'http://localhost:5000/api/v1/health';
const BENCH_TOKEN = process.env.BENCH_TOKEN || '';
const CONNECTIONS = Number(process.env.BENCH_CONNECTIONS || 100);
const DURATION_SECONDS = Number(process.env.BENCH_DURATION || 10);

async function runBenchmark() {
  const isHealthEndpoint = TARGET_URL.includes('/health');
  const headers = BENCH_TOKEN
    ? { Authorization: `Bearer ${BENCH_TOKEN}` }
    : {};

  console.log('\nStarting Saboot API Load Benchmark...');
  console.log(`Target URL             : ${TARGET_URL}`);
  console.log(`Auth Mode              : ${BENCH_TOKEN ? 'Bearer JWT Attached' : 'Public / Unauthenticated'}`);
  console.log(`Concurrent Connections : ${CONNECTIONS} virtual users`);
  console.log(`Test Duration          : ${DURATION_SECONDS} seconds\n`);

  const result = await autocannon({
    url: TARGET_URL,
    connections: CONNECTIONS,
    duration: DURATION_SECONDS,
    headers,
  });

  const avgRps = Math.round(result.requests.average);
  const podsForTarget = avgRps > 0 ? Math.ceil(1500 / avgRps) : 'N/A';

  console.log('================ SABOOT BENCHMARK REPORT ================');
  console.log(`Total Requests Handled   : ${result.requests.total}`);
  console.log(`Average Throughput (RPS) : ${avgRps} requests/sec`);
  console.log(`Average Latency          : ${result.latency.average} ms`);
  console.log(`p99 Latency              : ${result.latency.p99} ms`);
  console.log(`Errors / Timeouts        : ${result.errors} / ${result.timeouts}`);
  console.log('---------------------------------------------------------');
  if (isHealthEndpoint) {
    console.log('Note: /health is a lightweight in-memory endpoint (no MongoDB/Redis I/O).');
    console.log('For realistic DB+Redis capacity, pass BENCH_URL and BENCH_TOKEN.');
    console.log(`Estimated DB-bound Pod Count (~300-500 RPS/pod at 1,500 peak RPS): ~3 to 5 stateless pods`);
  } else {
    console.log(`40,000 Concurrent Users Capacity Math (~1,500 RPS peak):`);
    console.log(`Stateless Pods Required  : ~${podsForTarget} Node.js pods behind Load Balancer`);
  }
  console.log('=========================================================\n');
}

runBenchmark().catch((err) => {
  console.error(
    'Benchmark failed! Start the backend server in Terminal 1 first:',
    err.message
  );
  process.exit(1);
});
