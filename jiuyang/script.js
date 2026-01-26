const countdownDate = new Date('2026-07-03T00:00:00').getTime();

function updateCountdown() {
    const daysCards = document.querySelectorAll('.countdown-item:nth-child(1) .flip-card');
    const hoursCards = document.querySelectorAll('.countdown-item:nth-child(2) .flip-card');
    const minutesCards = document.querySelectorAll('.countdown-item:nth-child(3) .flip-card');
    const secondsCards = document.querySelectorAll('.countdown-item:nth-child(4) .flip-card');

    const now = new Date().getTime();
    const distance = countdownDate - now;

    if (distance < 0) {
        clearInterval(interval);
        return;
    }

    const days = Math.floor(distance / (1000 * 60 * 60 * 24));
    const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((distance % (1000 * 60)) / 1000);

    updateCards(daysCards, days.toString().padStart(3, '0'));
    updateCards(hoursCards, hours.toString().padStart(2, '0'));
    updateCards(minutesCards, minutes.toString().padStart(2, '0'));
    updateCards(secondsCards, seconds.toString().padStart(2, '0'));
}

function updateCards(cards, newValue) {
    const digits = newValue.split('');
    cards.forEach((card, index) => {
        card.textContent = digits[index];
    });
}

// 初始化
updateCountdown();
const interval = setInterval(updateCountdown, 1000);
