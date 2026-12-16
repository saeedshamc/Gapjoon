import os from 'node:os';

/**
 * Collect non-loopback IPv4 addresses for LAN URL hints.
 * @returns {string[]}
 */
export function getLanIPv4Addresses() {
  const nets = os.networkInterfaces();
  const addrs = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      const family = net.family === 4 || net.family === 'IPv4';
      if (family && !net.internal) {
        addrs.push(net.address);
      }
    }
  }
  // Stable unique list
  return [...new Set(addrs)];
}

/**
 * Print startup banner with every LAN URL.
 * @param {number} port
 * @param {{ log?: (...args: unknown[]) => void }} [opts]
 */
export function printLanUrls(port, opts = {}) {
  const log = opts.log ?? console.log;
  const ips = getLanIPv4Addresses();

  log('');
  log('  Gapjoon is running');
  log('  ─────────────────');
  log(`  Local:   http://127.0.0.1:${port}`);
  if (ips.length === 0) {
    log('  LAN:     (no non-loopback IPv4 address found)');
  } else {
    for (const ip of ips) {
      log(`  LAN:     http://${ip}:${port}`);
    }
  }
  log('');
  log('  Share a LAN URL with friends on the same Wi‑Fi or hotspot.');
  log(
    '  If others cannot connect, allow Node.js through the firewall'
  );
  log('  (Windows Defender Firewall prompt, or on Linux: ufw allow ' + port + ').');
  log('');
}
