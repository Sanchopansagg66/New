// Нереляционная БД (IndexedDB)
let dbInstance = null;
const DB_NAME = 'StockMarketDB_NoSQL';
const DB_VERSION = 2;

const STORES = {
    STOCKS: 'stocks',
    QUOTES: 'quotes',
    STATS: 'stats'
};

async function initNonRelationalDB() {
    return new Promise((resolve, reject) => {
        if (!window.indexedDB) {
            reject(new Error("IndexedDB не поддерживается в этом браузере"));
            return;
        }

        const request = window.indexedDB.open(DB_NAME, DB_VERSION);

        request.onerror = (event) => {
            console.error("❌ Ошибка открытия IndexedDB:", event.target.error);
            reject(event.target.error);
        };

        request.onsuccess = (event) => {
            dbInstance = event.target.result;

            // Обработка закрытия БД
            dbInstance.onclose = () => {
                console.log("IndexedDB соединение закрыто");
                dbInstance = null;
            };

            console.log("✅ Нереляционная БД (IndexedDB) инициализирована!");

            // Обновляем статистику
            updateNonRelationalStats();

            resolve(true);
        };

        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            console.log(`Обновление БД с версии ${event.oldVersion} до ${event.newVersion}`);

            // Создаем хранилище для акций
            if (!db.objectStoreNames.contains(STORES.STOCKS)) {
                const stockStore = db.createObjectStore(STORES.STOCKS, {
                    keyPath: 'ticker'
                });
                stockStore.createIndex('name', 'name', { unique: false });
                stockStore.createIndex('createdAt', 'createdAt', { unique: false });
            }

            // Создаем хранилище для котировок
            if (!db.objectStoreNames.contains(STORES.QUOTES)) {
                const quoteStore = db.createObjectStore(STORES.QUOTES, {
                    keyPath: ['ticker', 'date']
                });
                quoteStore.createIndex('date', 'date', { unique: false });
                quoteStore.createIndex('ticker', 'ticker', { unique: false });
                quoteStore.createIndex('close', 'close', { unique: false });
                quoteStore.createIndex('ticker_date', ['ticker', 'date'], { unique: true });
            }

            // Создаем хранилище для статистики (убираем уникальный индекс по name)
            if (!db.objectStoreNames.contains(STORES.STATS)) {
                const statsStore = db.createObjectStore(STORES.STATS, {
                    keyPath: 'id'
                });
                // Убираем уникальный индекс по name, чтобы можно было обновлять
                statsStore.createIndex('name', 'name', { unique: false });
            }
        };
    });
}

async function insertSampleDataNonRelational() {
    if (!dbInstance) {
        alert("Сначала инициализируйте нереляционную БД!");
        return false;
    }

    try {
        // Акции
        const stocks = [
            {
                ticker: 'AAPL',
                name: 'Apple Inc.',
                sector: 'Technology',
                createdAt: new Date().toISOString()
            },
            {
                ticker: 'GOOGL',
                name: 'Alphabet Inc.',
                sector: 'Technology',
                createdAt: new Date().toISOString()
            },
            {
                ticker: 'MSFT',
                name: 'Microsoft Corporation',
                sector: 'Technology',
                createdAt: new Date().toISOString()
            },
            {
                ticker: 'TSLA',
                name: 'Tesla Inc.',
                sector: 'Automotive',
                createdAt: new Date().toISOString()
            }
        ];

        // Вставка акций с использованием put (который обновляет или создает)
        const stockPromises = stocks.map(stock =>
            updateInStore(STORES.STOCKS, stock)
        );

        // Генерация котировок
        const today = new Date();
        const quotePromises = [];

        stocks.forEach(stock => {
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

                const quote = {
                    ticker: stock.ticker,
                    date: dateStr,
                    open: open,
                    high: high,
                    low: low,
                    close: close,
                    volume: volume,
                    indicators: {
                        sma_7: null,
                        sma_14: null,
                        sma_30: null
                    },
                    timestamp: new Date().toISOString()
                };

                quotePromises.push(updateInStore(STORES.QUOTES, quote));
            }
        });

        // Ждем завершения всех операций
        await Promise.all([...stockPromises, ...quotePromises]);

        // Обновляем статистику
        await updateNonRelationalStats();

        console.log("✅ Тестовые данные загружены в нереляционную БД");
        return true;
    } catch (error) {
        console.error("❌ Ошибка при загрузке тестовых данных:", error);
        return false;
    }
}

async function calculateSMANonRelational(period) {
    if (!dbInstance) {
        alert("БД не инициализирована!");
        return false;
    }

    try {
        // Получаем все тикеры
        const tickers = await getAllFromStore(STORES.STOCKS);

        for (const stock of tickers) {
            // Получаем все котировки для этого тикера
            const quotes = await getQuotesByTickerNonRelational(stock.ticker);

            // Рассчитываем SMA для каждой котировки
            for (let i = 0; i < quotes.length; i++) {
                if (i >= period - 1) {
                    let sum = 0;
                    for (let j = 0; j < period; j++) {
                        sum += quotes[i - j].close;
                    }
                    const sma = sum / period;

                    // Обновляем котировку с новым значением SMA
                    quotes[i].indicators[`sma_${period}`] = sma;

                    // Сохраняем обновленную котировку с использованием put
                    await updateInStore(STORES.QUOTES, quotes[i]);
                }
            }
        }

        console.log(`✅ SMA(${period}) рассчитана для всех котировок`);
        return true;
    } catch (error) {
        console.error(`❌ Ошибка расчета SMA(${period}):`, error);
        return false;
    }
}

async function getQuotesByTickerNonRelational(ticker) {
    if (!dbInstance) return [];

    return new Promise((resolve, reject) => {
        const transaction = dbInstance.transaction([STORES.QUOTES], 'readonly');
        const store = transaction.objectStore(STORES.QUOTES);
        const index = store.index('ticker');
        const range = IDBKeyRange.only(ticker);
        const request = index.getAll(range);

        request.onsuccess = () => {
            const quotes = request.result;
            // Сортируем по дате
            quotes.sort((a, b) => new Date(a.date) - new Date(b.date));
            resolve(quotes);
        };

        request.onerror = () => {
            reject(request.error);
        };
    });
}

async function updateNonRelationalStats() {
    if (!dbInstance) return;

    try {
        // Количество акций
        const stocks = await getAllFromStore(STORES.STOCKS);
        const stockCount = stocks.length;

        // Количество котировок
        const quotes = await getAllFromStore(STORES.QUOTES);
        const quoteCount = quotes.length;

        // Обновляем статистику в хранилище с использованием put (а не add)
        // put обновит существующую запись или создаст новую
        await updateInStore(STORES.STATS, {
            id: 'current_stats',
            name: 'current_stats',
            stockCount,
            quoteCount,
            updatedAt: new Date().toISOString()
        });

        // Обновляем UI через событие
        const event = new CustomEvent('updateStats', {
            detail: {
                dbType: 'nonrelational',
                stockCount,
                quoteCount
            }
        });
        document.dispatchEvent(event);

    } catch (error) {
        console.error("❌ Ошибка обновления статистики:", error);
        console.error("Детали ошибки:", error.message);
    }
}

async function clearNonRelationalDB() {
    if (!dbInstance) return false;

    try {
        // Очищаем все хранилища
        await clearStore(STORES.QUOTES);
        await clearStore(STORES.STOCKS);
        await clearStore(STORES.STATS);

        console.log("✅ Нереляционная БД очищена");
        await updateNonRelationalStats();
        return true;
    } catch (error) {
        console.error("❌ Ошибка очистки БД:", error);
        return false;
    }
}

// Вспомогательные функции для работы с IndexedDB

// Функция для обновления или добавления записи (использует put)
function updateInStore(storeName, data) {
    return new Promise((resolve, reject) => {
        const transaction = dbInstance.transaction([storeName], 'readwrite');
        const store = transaction.objectStore(storeName);
        const request = store.put(data);

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);

        // Обработка завершения транзакции
        transaction.oncomplete = () => {
            console.log(`Транзакция для ${storeName} завершена`);
        };

        transaction.onerror = (event) => {
            console.error(`Ошибка транзакции для ${storeName}:`, event.target.error);
        };
    });
}

// Функция для добавления записи (использует add - только если ключ не существует)
function addToStore(storeName, data) {
    return new Promise((resolve, reject) => {
        const transaction = dbInstance.transaction([storeName], 'readwrite');
        const store = transaction.objectStore(storeName);
        const request = store.add(data);

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}



function clearStore(storeName) {
    return new Promise((resolve, reject) => {
        const transaction = dbInstance.transaction([storeName], 'readwrite');
        const store = transaction.objectStore(storeName);
        const request = store.clear();

        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

// Функция для получения количества записей в хранилище
function getCountFromStore(storeName) {
    return new Promise((resolve, reject) => {
        const transaction = dbInstance.transaction([storeName], 'readonly');
        const store = transaction.objectStore(storeName);
        const request = store.count();

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// Функция для проверки существования записи
function existsInStore(storeName, key) {
    return new Promise((resolve, reject) => {
        const transaction = dbInstance.transaction([storeName], 'readonly');
        const store = transaction.objectStore(storeName);
        const request = store.get(key);

        request.onsuccess = () => resolve(!!request.result);
        request.onerror = () => reject(request.error);
    });
}

// Функция для удаления записи по ключу
function deleteFromStore(storeName, key) {
    return new Promise((resolve, reject) => {
        const transaction = dbInstance.transaction([storeName], 'readwrite');
        const store = transaction.objectStore(storeName);
        const request = store.delete(key);

        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}
// Добавьте эту функцию в nonrel_db_init.js (если ее еще нет):

// Функция для получения всех записей из хранилища
function getAllFromStore(storeName) {
    return new Promise((resolve, reject) => {
        if (!dbInstance) {
            reject(new Error('IndexedDB не инициализирована'));
            return;
        }

        try {
            const transaction = dbInstance.transaction([storeName], 'readonly');
            const store = transaction.objectStore(storeName);
            const request = store.getAll();

            request.onsuccess = () => {
                resolve(request.result || []);
            };

            request.onerror = () => {
                console.error(`Ошибка при получении данных из ${storeName}:`, request.error);
                reject(request.error);
            };
        } catch (error) {
            console.error('Ошибка в getAllFromStore:', error);
            reject(error);
        }
    });
}
// Экспортируем функции для использования в других файлах
window.NonRelationalDB = {
    init: initNonRelationalDB,
    insertSampleData: insertSampleDataNonRelational,
    calculateSMA: calculateSMANonRelational,
    getQuotesByTicker: getQuotesByTickerNonRelational,
    updateStats: updateNonRelationalStats,
    clear: clearNonRelationalDB,
    getStats: async () => {
        if (!dbInstance) return null;
        try {
            const stats = await getAllFromStore(STORES.STATS);
            return stats.find(s => s.id === 'current_stats') || null;
        } catch (error) {
            console.error("Ошибка получения статистики:", error);
            return null;
        }
    }
};