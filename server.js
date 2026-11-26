import http from 'http';
import https from 'https';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = process.env.PORT || 50080;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.esobin': 'application/octet-stream',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
};

const BASE_TKGM = 'https://cbsapi.tkgm.gov.tr/megsiswebapi.v3/api';
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const httpsAgent = new https.Agent({ rejectUnauthorized: process.env.TKGM_STRICT_TLS === '1' });

// Güvenlik: Yalnızca izin verilen istemci dosyaları servis edilir (.git, server.js, .NCZ vb. dışarıya kapalı)
const PUBLIC_FILES = new Set([
  'index.html',
  'style.css',
  'app.js',
  'CadView.js',
  'NczScanner.js',
  'DxfExporter.js',
  'DxfKmlParser.js',
  'proj4.js',
  'manifest.json',
  'icon.svg',
  'og-image.png',
  'apple-touch-icon.png',
  'imar_cihanbeyli.svg',
  'imar_cihanbeyli.esobin',
  'imar_kandil.svg',
  'imar_kandil.esobin',
  'imar_yapali.svg',
  'imar_yapali.esobin',
  'robots.txt',
  'sitemap.xml'
]);

// Güvenlik: Hafif Bellek İçi Hız Sınırlayıcı (Rate Limiter - DoS Engelleme)
const ipRequestCounters = new Map();
setInterval(() => {
  ipRequestCounters.clear();
}, 60000); // Her 60 saniyede bir sayaçları temizle

function checkRateLimit(ip, maxRequests = 180) {
  const current = ipRequestCounters.get(ip) || 0;
  if (current >= maxRequests) {
    return false;
  }
  ipRequestCounters.set(ip, current + 1);
  return true;
}

// Standart Web Güvenlik Başlıkları
function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
}

function proxyTkgmRequest(targetUrl, req, res) {
  const options = {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
      'Referer': 'https://parselsorgu.tkgm.gov.tr/',
      'Origin': 'https://parselsorgu.tkgm.gov.tr',
      'Accept': 'application/json, text/plain, */*'
    },
    agent: httpsAgent,
    timeout: 15000 // 15 saniye zaman aşımı
  };

  const apiReq = https.get(targetUrl, options, (apiRes) => {
    res.writeHead(apiRes.statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-cache'
    });
    apiRes.pipe(res);
  });

  apiReq.on('timeout', () => {
    apiReq.destroy();
    if (!res.headersSent) {
      res.writeHead(504, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'TKGM API istek zaman aşımına uğradı' }));
    }
  });

  apiReq.on('error', (err) => {
    console.error('TKGM API Proxy Hatası:', err.message);
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'TKGM API servisine ulaşılamadı', details: err.message }));
    }
  });

  req.on('close', () => {
    apiReq.destroy();
  });
}

const server = http.createServer((req, res) => {
  // Standart HTTP Güvenlik Başlıklarını Ekle
  setSecurityHeaders(res);

  // İstemci IP Adresi Tespiti (Yalnızca TRUST_PROXY=1 ise X-Forwarded-For dikkate alınır)
  const clientIp = (TRUST_PROXY && req.headers['x-forwarded-for'])
    ? String(req.headers['x-forwarded-for']).split(',')[0].trim()
    : (req.socket.remoteAddress || 'unknown');

  // Normalize URL (Hatalı/bozuk isteklerde sunucu çökmesini önle)
  let reqUrl;
  try {
    reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('400 Geçersiz İstek');
    return;
  }
  let pathname = reqUrl.pathname;

  // --- TKGM MEGSİS API PROXY ---
  if (pathname.startsWith('/api/tkgm/')) {
    if (!checkRateLimit(clientIp, 120)) {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Çok fazla istek yapıldı. Lütfen biraz bekleyip tekrar deneyin.' }));
      return;
    }

    const sub = pathname.replace('/api/tkgm/', '');
    let target = null;
    if (sub === 'iller') {
      target = `${BASE_TKGM}/idariYapi/ilListe`;
    } else if (sub.startsWith('ilceler/')) {
      const id = sub.split('/')[1];
      if (!/^\d+$/.test(id)) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Geçersiz il parametresi' }));
        return;
      }
      target = `${BASE_TKGM}/idariYapi/ilceListe/${id}`;
    } else if (sub.startsWith('mahalleler/')) {
      const id = sub.split('/')[1];
      if (!/^\d+$/.test(id)) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Geçersiz ilçe parametresi' }));
        return;
      }
      target = `${BASE_TKGM}/idariYapi/mahalleListe/${id}`;
    } else if (sub.startsWith('parsel/')) {
      const parts = sub.split('/');
      // /parsel/{mahalleId}/{ada}/{parsel}
      if (parts.length >= 4) {
        const mahalleId = parts[1];
        const ada = parts[2];
        const parsel = parts[3];
        // Katı doğrulama (Sadece sayı, harf, alt çizgi veya tire kabul edilir)
        if (!/^\d+$/.test(mahalleId) || !/^[0-9a-zA-Z_-]+$/.test(ada) || !/^[0-9a-zA-Z_-]+$/.test(parsel)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Geçersiz ada/parsel parametresi' }));
          return;
        }
        target = `${BASE_TKGM}/parsel/${mahalleId}/${ada}/${parsel}`;
      }
    } else if (sub.startsWith('koordinat/')) {
      const parts = sub.split('/');
      // /koordinat/{lat}/{lon}
      if (parts.length >= 3) {
        const lat = parseFloat(parts[1]);
        const lon = parseFloat(parts[2]);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 34 || lat > 44 || lon < 24 || lon > 47) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Koordinat Türkiye sınırları dışında veya geçersiz' }));
          return;
        }
        target = `${BASE_TKGM}/parsel/${lat.toFixed(7)}/${lon.toFixed(7)}/`;
      }
    }

    if (target) {
      proxyTkgmRequest(target, req, res);
      return;
    } else {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Geçersiz TKGM API isteği' }));
      return;
    }
  }

  if (pathname === '/') pathname = '/index.html';

  // Yalnızca GET/HEAD istekleri ve izinli istemci dosyaları servis edilir
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('405 İzin Verilmeyen Yöntem');
    return;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('400 Geçersiz Yol');
    return;
  }

  const requestedName = decodedPath.replace(/^\/+/, '');
  if (!PUBLIC_FILES.has(requestedName)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Bulunamadı');
    return;
  }

  const filePath = path.resolve(__dirname, requestedName);
  const relPath = path.relative(__dirname, filePath);
  if (relPath.startsWith('..') || path.isAbsolute(relPath)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Bulunamadı');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache, no-store, must-revalidate'
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      }
      res.end();
    });
    stream.pipe(res);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`EsoCAD Web Sunucusu çalışıyor: http://localhost:${PORT}`);
});
