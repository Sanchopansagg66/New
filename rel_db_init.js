// Реляционная БД (SQLite)
let db = null;
let dbInitialized = false;

async function initRelationalDB() {
    try {
        if (dbInitialized && db) {
            console.log("Реляционная БД уже инициализирована");
            return true;
        }

        // Загружаем SQL.js
        const SQL = await initSqlJs({
            locateFile: file => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/${file}`
        });

        // Создаем новую базу данных в памяти
        db = new SQL.Database();

        // Включаем поддержку внешних ключей
        db.exec("PRAGMA foreign_keys = ON;");

        // Создание таблицы акций
        db.exec(`
            CREATE TABLE IF NOT EXISTS stocks (
                                                  id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                  ticker TEXT UNIQUE NOT NULL,
                                                  name TEXT NOT NULL,
                                                  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        `);

        // Создание таблицы котировок
        db.exec(`
            CREATE TABLE IF NOT EXISTS quotes (
                                                  id INTEGER PRIMARY KEY AUTOINCREMENT,
                                                  stock_id INTEGER NOT NULL,
                                                  date DATE NOT NULL,
                                                  open REAL NOT NULL,
                                                  high REAL NOT NULL,
                                                  low REAL NOT NULL,
                                                  close REAL NOT NULL,
                                                  volume INTEGER NOT NULL,
                                                  sma_7 REAL,
                                                  sma_14 REAL,
                                                  sma_30 REAL,
                                                  FOREIGN KEY (stock_id) REFERENCES stocks(id) ON DELETE CASCADE,
                UNIQUE(stock_id, date)
                );
        `);

        // Индексы для ускорения поиска
        db.exec(`CREATE INDEX IF NOT EXISTS idx_quotes_date ON quotes(date);`);
        db.exec(`CREATE INDEX IF NOT EXISTS idx_quotes_stock_id ON quotes(stock_id);`);
        db.exec(`CREATE INDEX IF NOT EXISTS idx_quotes_close ON quotes(close);`);

        console.log("✅ Реляционная БД (SQLite) инициализирована!");
        dbInitialized = true;

        // Обновляем статистику
        updateRelationalStats();

        return true;
    } catch (error) {
        console.error("❌ Ошибка инициализации реляционной БД:", error);
        return false;
    }
}

function insertSampleDataRelational() {
    if (!db) {
        alert("Сначала инициализируйте реляционную БД!");
        return;
    }

    // Начинаем транзакцию
    db.exec("BEGIN TRANSACTION;");

    try {
        // Вставка тестовых акций
        const stocks = [
            ['AAPL', 'Apple Inc.'],
            ['GOOGL', 'Alphabet Inc.'],
            ['MSFT', 'Microsoft Corporation'],
            ['TSLA', 'Tesla Inc.']
        ];

        const insertStock = db.prepare("INSERT OR IGNORE INTO stocks (ticker, name) VALUES (?, ?)");
        stocks.forEach(([ticker, name]) => {
            insertStock.run([ticker, name]);
        });
        insertStock.free();

        // Вставка тестовых котировок
        const today = new Date();

        // Получаем ID всех акций
        const stockIds = {};
        const result = db.exec("SELECT id, ticker FROM stocks");
        if (result[0]) {
            result[0].values.forEach(row => {
                stockIds[row[1]] = row[0];
            });
        }

        // Генерируем данные для каждой акции
        Object.keys(stockIds).forEach(ticker => {
            const stockId = stockIds[ticker];
            const insertQuote = db.prepare(`
                INSERT OR IGNORE INTO quotes 
                (stock_id, date, open, high, low, close, volume)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `);

            // Генерация 30 дней данных
            for (let i = 29; i >= 0; i--) {
                const date = new Date(today);
                date.setDate(date.getDate() - i);
                const dateStr = date.toISOString().split('T')[0];

                const basePrice = 100 + Math.random() * 900;
                const open = basePrice;
                const close = basePrice + (Math.random() - 0.5) * 20;
                const high = Math.max(open, close) + Math.random() * 10;
                const low = Math.min(open, close) - Math.random() * 10;
                const volume = Math.floor(Math.random() * 10000000) + 1000000;

                insertQuote.run([stockId, dateStr, open, high, low, close, volume]);
            }
            insertQuote.free();
        });

        db.exec("COMMIT;");
        console.log("✅ Тестовые данные загружены в реляционную БД");

        // Обновляем статистику
        updateRelationalStats();

        return true;
    } catch (error) {
        db.exec("ROLLBACK;");
        console.error("❌ Ошибка при загрузке тестовых данных:", error);
        return false;
    }
}

function calculateSMARelational(period) {
    if (!db) {
        alert("БД не инициализирована!");
        return;
    }

    try {
        // Расчет SMA для каждой котировки
        const query = `
            WITH NumberedQuotes AS (
                SELECT 
                    id,
                    stock_id,
                    date,
                    close,
                    ROW_NUMBER() OVER (PARTITION BY stock_id ORDER BY date) as row_num
                FROM quotes
            )
            UPDATE quotes
            SET sma_${period} = (
                SELECT AVG(nq2.close)
                FROM NumberedQuotes nq2
                WHERE nq2.stock_id = quotes.stock_id
                  AND nq2.row_num BETWEEN 
                      (SELECT row_num FROM NumberedQuotes WHERE id = quotes.id) - ${period - 1}
                      AND (SELECT row_num FROM NumberedQuotes WHERE id = quotes.id)
            )
            WHERE EXISTS (
                SELECT 1 FROM NumberedQuotes nq 
                WHERE nq.id = quotes.id AND nq.row_num >= ${period}
            );
        `;

        db.exec(query);
        console.log(`✅ SMA(${period}) рассчитана для всех котировок`);
        return true;
    } catch (error) {
        console.error(`❌ Ошибка расчета SMA(${period}):`, error);
        return false;
    }
}

function getQuotesByTickerRelational(ticker) {
    if (!db) return [];

    try {
        const result = db.exec(`
            SELECT q.date, q.close, q.sma_7, q.sma_14, q.sma_30
            FROM quotes q
            JOIN stocks s ON q.stock_id = s.id
            WHERE s.ticker = '${ticker}'
            ORDER BY q.date ASC
        `);

        if (result[0] && result[0].values) {
            return result[0].values.map(row => ({
                date: row[0],
                close: parseFloat(row[1]),
                sma_7: row[2] ? parseFloat(row[2]) : null,
                sma_14: row[3] ? parseFloat(row[3]) : null,
                sma_30: row[4] ? parseFloat(row[4]) : null
            }));
        }
        return [];
    } catch (error) {
        console.error("❌ Ошибка получения котировок:", error);
        return [];
    }
}

function updateRelationalStats() {
    if (!db) return;

    try {
        // Количество акций
        const stocksResult = db.exec("SELECT COUNT(*) FROM stocks");
        const stockCount = stocksResult[0]?.values[0]?.[0] || 0;

        // Количество котировок
        const quotesResult = db.exec("SELECT COUNT(*) FROM quotes");
        const quoteCount = quotesResult[0]?.values[0]?.[0] || 0;

        // Обновляем UI через событие
        const event = new CustomEvent('updateStats', {
            detail: {
                dbType: 'relational',
                stockCount,
                quoteCount
            }
        });
        document.dispatchEvent(event);

    } catch (error) {
        console.error("❌ Ошибка обновления статистики:", error);
    }
}

function clearRelationalDB() {
    if (!db) return false;

    try {
        db.exec("BEGIN TRANSACTION;");
        db.exec("DELETE FROM quotes;");
        db.exec("DELETE FROM stocks;");
        db.exec("COMMIT;");

        console.log("✅ Реляционная БД очищена");
        updateRelationalStats();
        return true;
    } catch (error) {
        db.exec("ROLLBACK;");
        console.error("❌ Ошибка очистки БД:", error);
        return false;
    }
}

function executeQuery(sql) {
    if (!db) return null;
    try {
        return db.exec(sql);
    } catch (error) {
        console.error("❌ Ошибка выполнения запроса:", error);
        return null;
    }
}