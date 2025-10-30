const http = require('http');
const fs = require('fs');
const path = require('path');

// NOTE: We use mysql2's promise API. Install with: npm install mysql2
let mysql;
try {
    mysql = require('mysql2/promise');
} catch (e) {
    // If mysql2 is not installed the server will still start but /connect will return an informative error.
    mysql = null;
}

const PORT = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
    const { method, url } = req;

    // Serve the HTML form at '/'
    if (method === 'GET' && (url === '/' || url === '/index.html')) {
        const file = path.join(__dirname, 'index.html');
        fs.readFile(file, 'utf8', (err, data) => {
            if (err) {
                res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('Server error');
                return;
            }
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(data);
        });
        return;
    }

    // Handle POST /connect to test an RDS/MySQL connection using provided credentials.
    if (method === 'POST' && url === '/connect') {
        let body = '';
        req.on('data', (chunk) => { body += chunk; });
        req.on('end', async () => {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            // If mysql2 isn't installed, return an explanatory error.
            if (!mysql) {
                res.writeHead(500);
                res.end(JSON.stringify({ error: 'Server missing dependency mysql2. Run `npm install`.' }));
                return;
            }

            let payload;
            try {
                payload = JSON.parse(body || '{}');
            } catch (err) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Invalid JSON body' }));
                return;
            }

            const username = (payload.username || '').trim();
            const password = payload.password || '';
            if (!username) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'username is required' }));
                return;
            }

            // RDS connection details come from environment variables on the server.
            const host = process.env.RDS_HOST || process.env.DB_HOST || 'YOUR_RDS_HOST';
            const port = parseInt(process.env.RDS_PORT || process.env.DB_PORT || '3306', 10);
            const database = process.env.RDS_NAME || process.env.DB_NAME || 'YOUR_DB_NAME';

            try {
                const conn = await mysql.createConnection({ host, port, user: username, password, database });
                // quick health check
                const [rows] = await conn.query('SELECT 1 AS ok');
                await conn.end();
                res.writeHead(200);
                res.end(JSON.stringify({ message: 'Connected', info: rows }));
            } catch (err) {
                res.writeHead(500);
                res.end(JSON.stringify({ error: err.message }));
            }
        });
        return;
    }

    // Not Found for other routes
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found\n');
});

server.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT}`);
});

process.on('SIGINT', () => {
    console.log('Shutting down...');
    server.close(() => process.exit(0));
});