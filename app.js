// Основное приложение
document.addEventListener('DOMContentLoaded', () => {
    // Элементы DOM
    const elements = {
        dbTypeSelect: document.getElementById('dbType'),
        initDbButton: document.getElementById('initDb'),
        clearDbButton: document.getElementById('clearDb'),
        addStockButton: document.getElementById('addStock'),
        tickerInput: document.getElementById('tickerInput'),
        loadSampleDataButton: document.getElementById('loadSampleData'),
        calculateSMAButton: document.getElementById('calculateSMA'),
        smaPeriodInput: document.getElementById('smaPeriod'),
        showDataButton: document.getElementById('showData'),
        showStatsButton: document.getElementById('showStats'),
        runPerformanceTestButton: document.getElementById('runPerformanceTest'),
        stockListElement: document.getElementById('stockList'),
        dataOutputElement: document.getElementById('dataOutput'),
        perfResultElement: document.getElementById('perfResult'),
        stockCountElement: document.getElementById('stockCount'),
        quoteCountElement: document.getElementById('quoteCount'),
        systemInfoElement: document.getElementById('systemInfo'),
        chartLegend: document.getElementById('chartLegend'),
        dataModal: document.getElementById('dataModal'),
        modalBody: document.getElementById('modalBody')
    };

    // Состояние приложения
    let state = {
        selectedStocks: new Set(['AAPL', 'GOOGL']),
        currentDBType: 'relational',
        chart: null,
        performanceResults: [],
        colors: {
            'AAPL': '#3498db',
            'GOOGL': '#e74c3c',
            'MSFT': '#2ecc71',
            'TSLA': '#f39c12',
            'AMZN': '#9b59b6',
            'FB': '#1abc9c',
            'NFLX': '#d35400',
            'NVDA': '#34495e'
        },
        visibleLines: {
            'AAPL_close': true,
            'GOOGL_close': true
        }
    };

    // Инициализация
    function init() {
        setupEventListeners();
        updateStockList();
        initChart();
        updateSystemInfo();

        // Подписываемся на события обновления статистики
        document.addEventListener('updateStats', handleStatsUpdate);

        // Подписываемся на событие удаления акций
        document.addEventListener('removeStock', handleRemoveStock);
    }

    // Настройка обработчиков событий
    function setupEventListeners() {
        // Инициализация БД
        elements.initDbButton.addEventListener('click', handleInitDB);

        // Очистка БД
        elements.clearDbButton.addEventListener('click', handleClearDB);

        // Добавление акции
        elements.addStockButton.addEventListener('click', handleAddStock);

        // Загрузка тестовых данных
        elements.loadSampleDataButton.addEventListener('click', handleLoadSampleData);

        // Расчет SMA
        elements.calculateSMAButton.addEventListener('click', handleCalculateSMA);

        // Показать данные
        elements.showDataButton.addEventListener('click', handleShowData);

        // Показать статистику
        elements.showStatsButton.addEventListener('click', handleShowStats);

        // Тест производительности
        elements.runPerformanceTestButton.addEventListener('click', handlePerformanceTest);

        // Изменение типа БД
        elements.dbTypeSelect.addEventListener('change', (e) => {
            state.currentDBType = e.target.value;
            console.log(`Тип БД изменен на: ${state.currentDBType}`);
            updateChart();
        });

        // Быстрое добавление акции по Enter
        elements.tickerInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                handleAddStock();
            }
        });

        // Закрытие модального окна при клике вне его
        elements.dataModal.addEventListener('click', (e) => {
            if (e.target === elements.dataModal) {
                closeModal();
            }
        });
    }

    // Обработчики событий
    async function handleInitDB() {
        const dbType = state.currentDBType;
        let success = false;

        showNotification('🔄 Инициализация базы данных...', 'info');

        if (dbType === 'relational') {
            success = await initRelationalDB();
            if (success) {
                showNotification('✅ Реляционная БД (SQLite) готова к работе!', 'success');
            }
        } else {
            success = await initNonRelationalDB();
            if (success) {
                showNotification('✅ Нереляционная БД (IndexedDB) готова к работе!', 'success');
            }
        }

        if (success) {
            updateStockList();
            updateChart();
        }
    }

    async function handleClearDB() {
        if (confirm('Вы уверены, что хотите очистить все данные в текущей БД?')) {
            let success = false;

            if (state.currentDBType === 'relational') {
                success = clearRelationalDB();
            } else {
                success = await clearNonRelationalDB();
            }

            if (success) {
                showNotification('✅ Данные успешно очищены!', 'success');
                elements.dataOutputElement.textContent = 'Данные очищены';
                updateChart();
            }
        }
    }

    function handleAddStock() {
        const ticker = elements.tickerInput.value.trim().toUpperCase();
        if (!ticker) {
            showNotification('❌ Введите тикер акции!', 'error');
            return;
        }

        const validTickers = ['AAPL', 'GOOGL', 'MSFT', 'TSLA', 'AMZN', 'FB', 'NFLX', 'NVDA'];
        if (!validTickers.includes(ticker)) {
            showNotification(`❌ Тикер ${ticker} не найден в тестовых данных. Используйте: ${validTickers.join(', ')}`, 'error');
            return;
        }

        state.selectedStocks.add(ticker);
        state.visibleLines[`${ticker}_close`] = true;
        elements.tickerInput.value = '';
        updateStockList();
        updateChart();

        showNotification(`✅ Акция ${ticker} добавлена для анализа`, 'success');
    }

    async function handleLoadSampleData() {
        if (state.currentDBType === 'relational') {
            if (!db) {
                showNotification('❌ Сначала инициализируйте реляционную БД!', 'error');
                return;
            }
            showNotification('🔄 Загрузка тестовых данных в SQLite...', 'info');
            const success = insertSampleDataRelational();
            if (success) {
                showNotification('✅ Тестовые данные загружены в SQLite!', 'success');
            }
        } else {
            if (!dbInstance) {
                showNotification('❌ Сначала инициализируйте нереляционную БД!', 'error');
                return;
            }
            showNotification('🔄 Загрузка тестовых данных в IndexedDB...', 'info');
            const success = await insertSampleDataNonRelational();
            if (success) {
                showNotification('✅ Тестовые данные загружены в IndexedDB!', 'success');
            }
        }

        updateChart();
    }

    async function handleCalculateSMA() {
        const period = parseInt(elements.smaPeriodInput.value);
        if (isNaN(period) || period < 2 || period > 50) {
            showNotification('❌ Введите корректный период (2-50)!', 'error');
            return;
        }

        let success = false;
        showNotification(`🔄 Расчет SMA(${period})...`, 'info');

        if (state.currentDBType === 'relational') {
            success = calculateSMARelational(period);
        } else {
            success = await calculateSMANonRelational(period);
        }

        if (success) {
            showNotification(`✅ SMA(${period}) успешно рассчитана!`, 'success');

            // Добавляем SMA линии для всех выбранных акций
            state.selectedStocks.forEach(ticker => {
                state.visibleLines[`${ticker}_sma_${period}`] = true;
            });

            updateChart();
            updateChartLegend();
        }
    }

    async function handleShowData() {
        openModal();

        let content = '';
        showNotification('🔄 Загрузка детальных данных...', 'info');

        if (state.currentDBType === 'relational') {
            if (!db) {
                content = '<p class="error-message">❌ Реляционная БД не инициализирована</p>';
            } else {
                content = await getDetailedDataRelational();
            }
        } else {
            if (!dbInstance) {
                content = '<p class="error-message">❌ Нереляционная БД не инициализирована</p>';
            } else {
                content = await getDetailedDataNonRelational();
            }
        }

        elements.modalBody.innerHTML = content;
        showNotification('✅ Данные успешно загружены', 'success');
    }

    async function getDetailedDataRelational() {
        let html = '<table class="data-table">';
        html += '<thead><tr><th>Тикер</th><th>Дата</th><th>Открытие</th><th>Макс.</th><th>Мин.</th><th>Закрытие</th><th>Объем</th><th>Изменение %</th></tr></thead><tbody>';

        try {
            const result = db.exec(`
                SELECT s.ticker, q.date, q.open, q.high, q.low, q.close, q.volume,
                       ROUND(((q.close - LAG(q.close) OVER (PARTITION BY s.ticker ORDER BY q.date)) / LAG(q.close) OVER (PARTITION BY s.ticker ORDER BY q.date) * 100), 2) as change_percent
                FROM quotes q 
                JOIN stocks s ON q.stock_id = s.id 
                ORDER BY q.date DESC, s.ticker
                LIMIT 50
            `);

            if (result[0] && result[0].values.length > 0) {
                result[0].values.forEach((row) => {
                    const [ticker, date, open, high, low, close, volume, changePercent] = row;
                    const changeClass = changePercent >= 0 ? 'positive' : 'negative';
                    const changeSign = changePercent >= 0 ? '+' : '';

                    html += `<tr>
                        <td><strong>${ticker}</strong></td>
                        <td>${date}</td>
                        <td>$${open.toFixed(2)}</td>
                        <td>$${high.toFixed(2)}</td>
                        <td>$${low.toFixed(2)}</td>
                        <td><strong>$${close.toFixed(2)}</strong></td>
                        <td>${parseInt(volume).toLocaleString()}</td>
                        <td class="${changeClass}">${changeSign}${changePercent || 0}%</td>
                    </tr>`;
                });
            } else {
                html += '<tr><td colspan="8" style="text-align: center;">Нет данных в БД</td></tr>';
            }
        } catch (error) {
            console.error('Ошибка при получении данных:', error);
            html += '<tr><td colspan="8" style="text-align: center; color: #e74c3c;">Ошибка загрузки данных</td></tr>';
        }

        html += '</tbody></table>';
        return html;
    }

    async function getDetailedDataNonRelational() {
        let html = '<table class="data-table">';
        html += '<thead><tr><th>Тикер</th><th>Дата</th><th>Открытие</th><th>Макс.</th><th>Мин.</th><th>Закрытие</th><th>Объем</th></tr></thead><tbody>';

        try {
            const quotes = await getAllFromStore('quotes');
            if (quotes && quotes.length > 0) {
                // Группируем по тикеру и сортируем по дате
                const grouped = {};
                quotes.forEach(quote => {
                    if (!grouped[quote.ticker]) {
                        grouped[quote.ticker] = [];
                    }
                    grouped[quote.ticker].push(quote);
                });

                // Сортируем каждую группу по дате и берем последние 50 записей
                let allQuotes = [];
                Object.keys(grouped).forEach(ticker => {
                    const sorted = grouped[ticker].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 10);
                    allQuotes = [...allQuotes, ...sorted];
                });

                // Сортируем все котировки по дате
                allQuotes.sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 50);

                allQuotes.forEach(quote => {
                    html += `<tr>
                        <td><strong>${quote.ticker}</strong></td>
                        <td>${quote.date}</td>
                        <td>$${quote.open.toFixed(2)}</td>
                        <td>$${quote.high.toFixed(2)}</td>
                        <td>$${quote.low.toFixed(2)}</td>
                        <td><strong>$${quote.close.toFixed(2)}</strong></td>
                        <td>${parseInt(quote.volume).toLocaleString()}</td>
                    </tr>`;
                });
            } else {
                html += '<tr><td colspan="7" style="text-align: center;">Нет данных в БД</td></tr>';
            }
        } catch (error) {
            console.error('Ошибка при получении данных:', error);
            html += '<tr><td colspan="7" style="text-align: center; color: #e74c3c;">Ошибка загрузки данных</td></tr>';
        }

        html += '</tbody></table>';
        return html;
    }

    function handleShowStats() {
        let output = `=== СТАТИСТИКА СИСТЕМЫ ===\n\n`;
        output += `Тип БД: ${state.currentDBType === 'relational' ? 'SQLite (Реляционная)' : 'IndexedDB (Нереляционная)'}\n`;
        output += `Акций для анализа: ${state.selectedStocks.size}\n`;
        output += `Выбранные акции: ${Array.from(state.selectedStocks).join(', ')}\n`;
        output += `Период SMA: ${elements.smaPeriodInput.value} дней\n\n`;

        // Информация о цветах
        output += `Цветовая схема:\n`;
        state.selectedStocks.forEach(ticker => {
            output += `  ${ticker}: ${state.colors[ticker] || '#3498db'}\n`;
        });

        output += `\n=== ИСТОРИЯ ПРОИЗВОДИТЕЛЬНОСТИ ===\n`;
        if (state.performanceResults.length > 0) {
            state.performanceResults.forEach((result, index) => {
                output += `Тест ${index + 1}: ${result}\n`;
            });
        } else {
            output += 'Тесты не проводились\n';
        }

        elements.dataOutputElement.textContent = output;
        showNotification('✅ Статистика загружена', 'success');
    }

    async function handlePerformanceTest() {
        const startTime = performance.now();
        const testSize = 100;

        if (state.currentDBType === 'relational') {
            if (!db) {
                showNotification('❌ Сначала инициализируйте реляционную БД!', 'error');
                return;
            }

            showNotification('⚡ Тестирование производительности SQLite...', 'info');

            for (let i = 0; i < testSize; i++) {
                db.exec(`SELECT COUNT(*) FROM quotes WHERE close > 100`);
            }

            elements.perfResultElement.textContent =
                `SQLite: ${testSize} SELECT запросов выполнено за `;
        } else {
            if (!dbInstance) {
                showNotification('❌ Сначала инициализируйте нереляционную БД!', 'error');
                return;
            }

            showNotification('⚡ Тестирование производительности IndexedDB...', 'info');

            for (let i = 0; i < testSize; i++) {
                await getAllFromStore('quotes');
            }

            elements.perfResultElement.textContent =
                `IndexedDB: ${testSize} операций чтения выполнено за `;
        }

        const endTime = performance.now();
        const duration = (endTime - startTime).toFixed(2);

        elements.perfResultElement.textContent += `${duration} мс`;

        // Сохраняем результат
        const result = `${state.currentDBType}: ${duration} мс (${testSize} операций)`;
        state.performanceResults.push(result);

        showNotification(`✅ Тест завершен за ${duration} мс`, 'success');
    }

    function handleRemoveStock(event) {
        const ticker = event.detail.ticker;
        state.selectedStocks.delete(ticker);

        // Удаляем связанные линии из видимых
        Object.keys(state.visibleLines).forEach(key => {
            if (key.startsWith(`${ticker}_`)) {
                delete state.visibleLines[key];
            }
        });

        updateStockList();
        updateChart();
        updateChartLegend();

        showNotification(`✅ Акция ${ticker} удалена из анализа`, 'info');
    }

    function handleStatsUpdate(event) {
        const { dbType, stockCount, quoteCount } = event.detail;

        if (dbType === state.currentDBType) {
            elements.stockCountElement.textContent = stockCount;
            elements.quoteCountElement.textContent = quoteCount;
        }
    }

    // Функции для работы с графиком
    function initChart() {
        const ctx = document.getElementById('priceChart').getContext('2d');

        // Создаем градиент для фона
        const gradient = ctx.createLinearGradient(0, 0, 0, 400);
        gradient.addColorStop(0, 'rgba(52, 152, 219, 0.3)');
        gradient.addColorStop(1, 'rgba(52, 152, 219, 0.05)');

        state.chart = new Chart(ctx, {
            type: 'line',
            data: {
                datasets: []
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: {
                    duration: 1000,
                    easing: 'easeOutQuart'
                },
                interaction: {
                    mode: 'index',
                    intersect: false
                },
                plugins: {
                    legend: {
                        display: false // Мы используем кастомную легенду
                    },
                    tooltip: {
                        backgroundColor: 'rgba(30, 30, 46, 0.95)',
                        titleColor: '#ffffff',
                        bodyColor: '#ffffff',
                        borderColor: '#3498db',
                        borderWidth: 1,
                        cornerRadius: 8,
                        padding: 12,
                        displayColors: true,
                        callbacks: {
                            label: function(context) {
                                let label = context.dataset.label || '';
                                if (label) {
                                    label = label.split(' - ')[0];
                                }
                                const value = context.parsed.y;
                                return `${label}: $${value.toFixed(2)}`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: {
                            color: 'rgba(255, 255, 255, 0.1)',
                            drawBorder: false
                        },
                        ticks: {
                            color: '#a0a0c0',
                            font: {
                                size: 11
                            },
                            maxTicksLimit: 10
                        },
                        title: {
                            display: true,
                            text: 'Дни торгов',
                            color: '#ffffff',
                            font: {
                                size: 14,
                                weight: 'bold'
                            },
                            padding: {top: 10}
                        }
                    },
                    y: {
                        grid: {
                            color: 'rgba(255, 255, 255, 0.1)',
                            drawBorder: false
                        },
                        ticks: {
                            color: '#a0a0c0',
                            font: {
                                size: 11
                            },
                            callback: function(value) {
                                return '$' + value.toLocaleString();
                            }
                        },
                        title: {
                            display: true,
                            text: 'Цена закрытия ($)',
                            color: '#ffffff',
                            font: {
                                size: 14,
                                weight: 'bold'
                            },
                            padding: {bottom: 10}
                        }
                    }
                },
                elements: {
                    point: {
                        radius: 0,
                        hoverRadius: 6,
                        hoverBorderWidth: 2,
                        hoverBackgroundColor: '#ffffff'
                    },
                    line: {
                        tension: 0.4,
                        borderWidth: 2
                    }
                }
            }
        });

        updateChartLegend();
    }

    async function updateChart() {
        if (!state.chart) return;

        const datasets = [];
        const labels = [];

        // Собираем данные для каждой акции
        for (const ticker of state.selectedStocks) {
            let quotes = [];

            if (state.currentDBType === 'relational' && db) {
                quotes = getQuotesByTickerRelational(ticker);
            } else if (dbInstance) {
                quotes = await getQuotesByTickerNonRelational(ticker);
            }

            if (quotes.length > 0) {
                // Создаем метки для оси X (первые 30 дней или все)
                if (labels.length === 0) {
                    for (let i = 0; i < Math.min(quotes.length, 30); i++) {
                        labels.push(`День ${i + 1}`);
                    }
                }

                const baseColor = state.colors[ticker] || '#3498db';

                // График цен закрытия
                if (state.visibleLines[`${ticker}_close`]) {
                    const closeData = quotes.slice(0, 30).map(q => q.close);

                    datasets.push({
                        label: `${ticker} - Цена закрытия`,
                        data: closeData,
                        borderColor: baseColor,
                        backgroundColor: baseColor + '40',
                        borderWidth: 3,
                        fill: false,
                        tension: 0.4,
                        pointRadius: 0,
                        pointHoverRadius: 6,
                        pointHoverBackgroundColor: baseColor
                    });
                }

                // График SMA
                const smaPeriod = parseInt(elements.smaPeriodInput.value);
                if (state.visibleLines[`${ticker}_sma_${smaPeriod}`]) {
                    let smaData = [];

                    if (state.currentDBType === 'relational') {
                        smaData = quotes.slice(0, 30).map(q => q[`sma_${smaPeriod}`]);
                    } else {
                        smaData = quotes.slice(0, 30).map(q =>
                            q.indicators ? q.indicators[`sma_${smaPeriod}`] : null
                        );
                    }

                    // Фильтруем null значения
                    const validSmaData = smaData.map((value, index) =>
                        value !== null && !isNaN(value) ? value : null
                    );

                    if (validSmaData.some(v => v !== null)) {
                        datasets.push({
                            label: `${ticker} - SMA(${smaPeriod})`,
                            data: validSmaData,
                            borderColor: baseColor,
                            backgroundColor: 'transparent',
                            borderWidth: 2,
                            borderDash: [5, 5],
                            fill: false,
                            tension: 0.4,
                            pointRadius: 0,
                            pointHoverRadius: 6
                        });
                    }
                }
            }
        }

        // Обновляем график
        state.chart.data.labels = labels;
        state.chart.data.datasets = datasets;
        state.chart.update();

        // Обновляем легенду
        updateChartLegend();
    }

    function updateChartLegend() {
        if (!elements.chartLegend) return;

        let legendHTML = '';

        // Генерируем элементы легенды для каждой акции
        state.selectedStocks.forEach(ticker => {
            const baseColor = state.colors[ticker] || '#3498db';
            const smaPeriod = parseInt(elements.smaPeriodInput.value);

            // Цена закрытия
            const closeVisible = state.visibleLines[`${ticker}_close`];
            legendHTML += `
                <div class="legend-item ${closeVisible ? '' : 'inactive'}" 
                     onclick="toggleLine('${ticker}_close')">
                    <div class="legend-color" style="background: ${baseColor};"></div>
                    <span>${ticker} (Close)</span>
                </div>
            `;

            // SMA (только если была рассчитана)
            const smaVisible = state.visibleLines[`${ticker}_sma_${smaPeriod}`];
            legendHTML += `
                <div class="legend-item ${smaVisible ? '' : 'inactive'}" 
                     onclick="toggleLine('${ticker}_sma_${smaPeriod}')">
                    <div class="legend-color" style="background: ${baseColor}; border: 1px dashed ${baseColor}; background: transparent;"></div>
                    <span>${ticker} (SMA${smaPeriod})</span>
                </div>
            `;
        });

        elements.chartLegend.innerHTML = legendHTML;
    }

    // Функции для работы с модальным окном
    function openModal() {
        elements.dataModal.style.display = 'flex';
        setTimeout(() => {
            elements.dataModal.style.opacity = '1';
        }, 10);
    }

    function closeModal() {
        elements.dataModal.style.opacity = '0';
        setTimeout(() => {
            elements.dataModal.style.display = 'none';
        }, 300);
    }

    // Вспомогательные функции
    function updateStockList() {
        elements.stockListElement.innerHTML = '';
        state.selectedStocks.forEach(ticker => {
            const li = document.createElement('li');
            li.innerHTML = `
                <span style="color: ${state.colors[ticker] || '#3498db'}; font-weight: bold;">${ticker}</span> 
                <button onclick="removeStock('${ticker}')" style="background: ${state.colors[ticker] || '#3498db'};">×</button>
            `;
            elements.stockListElement.appendChild(li);
        });
    }

    function showNotification(text, type = 'info') {
        // Удаляем предыдущие уведомления
        document.querySelectorAll('.notification').forEach(el => el.remove());

        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = text;
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 15px 25px;
            border-radius: 8px;
            color: white;
            font-weight: 600;
            z-index: 1001;
            box-shadow: 0 5px 15px rgba(0,0,0,0.2);
            animation: slideInRight 0.3s ease-out;
        `;

        document.body.appendChild(notification);

        // Автоматическое скрытие через 3 секунды
        setTimeout(() => {
            notification.style.animation = 'slideOutRight 0.3s ease-out forwards';
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }

    function updateSystemInfo() {
        const info = `
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                <div><strong>Браузер:</strong> ${navigator.userAgent.split(') ')[0].split(' (')[1] || navigator.userAgent.substring(0, 50)}</div>
                <div><strong>IndexedDB:</strong> ${window.indexedDB ? '✅ Поддерживается' : '❌ Не поддерживается'}</div>
                <div><strong>Память:</strong> ${navigator.deviceMemory || 'Неизвестно'} GB</div>
                <div><strong>Язык:</strong> ${navigator.language}</div>
                <div><strong>Онлайн:</strong> ${navigator.onLine ? '✅ Да' : '❌ Нет'}</div>
                <div><strong>Платформа:</strong> ${navigator.platform}</div>
            </div>
        `;

        elements.systemInfoElement.innerHTML = info;
    }

    // Инициализируем приложение
    init();

    // Делаем функции доступными глобально
    window.removeStock = function(ticker) {
        const event = new CustomEvent('removeStock', { detail: { ticker } });
        document.dispatchEvent(event);
    };

    window.toggleLine = function(lineId) {
        state.visibleLines[lineId] = !state.visibleLines[lineId];
        updateChart();
        updateChartLegend();
    };

    window.closeModal = closeModal;
});

// Добавляем стили для анимации уведомлений
const style = document.createElement('style');
style.textContent = `
    @keyframes slideInRight {
        from {
            transform: translateX(100%);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    @keyframes slideOutRight {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(100%);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style);