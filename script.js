class Clock26 {
    constructor() {
        this.canvas = document.getElementById('clockCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.centerX = this.canvas.width / 2;
        this.centerY = this.canvas.height / 2;
        this.radius = 250;
        
        this.serverTime = null;
        this.localOffset = 0;
        this.targetOffset = 0;
        this.lastSyncTime = null;
        this.nextSyncTime = null;
        this.syncInterval = 12 * 60 * 60 * 1000;
        this.isOnline = true;
        this.isSyncInFlight = false;
        this.lastHour13Sync = null;
        this.lastSeconds = -1;
        
        this.init();
    }
    
    async init() {
        await this.syncWithServer();
        this.updateClock();
        setInterval(() => this.updateClock(), 50);
        this.scheduleSyncCheck();
    }
    
    async syncWithServer() {
        if (this.isSyncInFlight) {
            console.log('Синхронизация вече е в процес, пропускам...');
            return;
        }
        
        this.isSyncInFlight = true;
        const statusDot = document.getElementById('syncStatus');
        const statusText = document.getElementById('syncText');
        
        statusDot.className = 'status-dot syncing';
        statusText.textContent = 'Синхронизация...';
        
        try {
            const response = await fetch('https://worldtimeapi.org/api/timezone/Etc/UTC', {
                signal: AbortSignal.timeout(5000)
            });
            
            if (!response.ok) throw new Error('Network response was not ok');
            
            const data = await response.json();
            const serverTimestamp = new Date(data.datetime).getTime();
            const localTimestamp = Date.now();
            
            const newOffset = serverTimestamp - localTimestamp;
            const offsetDiff = Math.abs(newOffset - this.localOffset);
            
            if (offsetDiff < 1000) {
                this.localOffset = newOffset;
            } else {
                this.targetOffset = newOffset;
                const steps = 20;
                const stepSize = (newOffset - this.localOffset) / steps;
                let currentStep = 0;
                
                const smoothTransition = setInterval(() => {
                    currentStep++;
                    this.localOffset += stepSize;
                    
                    if (currentStep >= steps) {
                        this.localOffset = this.targetOffset;
                        clearInterval(smoothTransition);
                    }
                }, 50);
            }
            
            this.lastSyncTime = new Date();
            this.nextSyncTime = new Date(this.lastSyncTime.getTime() + this.syncInterval);
            this.isOnline = true;
            
            statusDot.className = 'status-dot synced';
            statusText.textContent = 'Синхронизиран';
            
            this.updateSyncInfo();
            
            console.log('Синхронизация успешна. Офсет:', this.localOffset, 'ms');
        } catch (error) {
            console.warn('Синхронизацията със сървъра се провали:', error.message);
            console.log('Използвам локално време на компютъра');
            
            if (this.localOffset === 0) {
                this.localOffset = 0;
            }
            this.isOnline = false;
            
            this.nextSyncTime = new Date(Date.now() + this.syncInterval);
            
            statusDot.className = 'status-dot offline';
            statusText.textContent = 'Офлайн режим';
            
            document.getElementById('lastSync').textContent = 'Последна синхронизация: Няма връзка';
            const nextSyncStr = this.nextSyncTime.toLocaleTimeString('bg-BG');
            document.getElementById('nextSync').textContent = `Следваща синхронизация: ${nextSyncStr}`;
        } finally {
            this.isSyncInFlight = false;
        }
    }
    
    getCurrentTime() {
        return new Date(Date.now() + this.localOffset);
    }
    
    convertTo26HourSystem(date) {
        const hours24 = date.getHours();
        const minutes = date.getMinutes();
        const seconds = date.getSeconds();
        const milliseconds = date.getMilliseconds();
        
        const totalSecondsInDay = hours24 * 3600 + minutes * 60 + seconds + milliseconds / 1000;
        const totalSecondsIn26Hours = 26 * 3600;
        const totalSecondsIn24Hours = 24 * 3600;
        
        const seconds26InDay = (totalSecondsInDay / totalSecondsIn24Hours) * totalSecondsIn26Hours;
        
        const hours26 = Math.floor(seconds26InDay / 3600);
        const minutes26 = Math.floor((seconds26InDay % 3600) / 60);
        const seconds26 = Math.floor(seconds26InDay % 60);
        const milliseconds26 = Math.floor((seconds26InDay % 1) * 1000);
        
        return {
            hours: hours26,
            minutes: minutes26,
            seconds: seconds26,
            milliseconds: milliseconds26,
            totalSeconds: seconds26InDay
        };
    }
    
    scheduleSyncCheck() {
        setInterval(() => {
            const currentTime = this.getCurrentTime();
            const time26 = this.convertTo26HourSystem(currentTime);
            
            const currentHour13Key = `${currentTime.getDate()}-${time26.hours === 13 ? 'AM' : 'PM'}`;
            
            if (time26.hours === 13 && time26.minutes === 0 && time26.seconds === 0) {
                if (this.lastHour13Sync !== currentHour13Key) {
                    console.log('Достигнахме 13:00:00 - иницииране на синхронизация');
                    this.lastHour13Sync = currentHour13Key;
                    this.syncWithServer();
                }
            }
        }, 1000);
    }
    
    updateSyncInfo() {
        if (this.lastSyncTime) {
            const lastSyncStr = this.lastSyncTime.toLocaleTimeString('bg-BG');
            document.getElementById('lastSync').textContent = `Последна синхронизация: ${lastSyncStr}`;
        }
        
        if (this.nextSyncTime) {
            const nextSyncStr = this.nextSyncTime.toLocaleTimeString('bg-BG');
            document.getElementById('nextSync').textContent = `Следваща синхронизация: ${nextSyncStr}`;
        }
    }
    
    updateClock() {
        const currentTime = this.getCurrentTime();
        const time26 = this.convertTo26HourSystem(currentTime);
        
        document.getElementById('time26').textContent = 
            `${String(time26.hours).padStart(2, '0')}:${String(time26.minutes).padStart(2, '0')}`;
        
        this.drawClock(time26);
    }
    
    drawClock(time26) {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.drawClockFace();
        this.drawNumbers();
        this.drawTicks();
        this.drawHands(time26);
        this.drawCenterDot();
    }
    
    drawClockFace() {
        this.ctx.beginPath();
        this.ctx.arc(this.centerX, this.centerY, this.radius, 0, 2 * Math.PI);
        this.ctx.fillStyle = 'white';
        this.ctx.fill();
        this.ctx.strokeStyle = '#333';
        this.ctx.lineWidth = 4;
        this.ctx.stroke();
        
        this.ctx.beginPath();
        this.ctx.moveTo(this.centerX, this.centerY - this.radius);
        this.ctx.lineTo(this.centerX, this.centerY + this.radius);
        this.ctx.strokeStyle = '#e0e0e0';
        this.ctx.lineWidth = 1;
        this.ctx.stroke();
        
        this.ctx.beginPath();
        this.ctx.moveTo(this.centerX - this.radius, this.centerY);
        this.ctx.lineTo(this.centerX + this.radius, this.centerY);
        this.ctx.stroke();
    }
    
    drawNumbers() {
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        
        for (let i = 0; i < 13; i++) {
            const num = i === 0 ? 13 : i;
            const num2 = num + 13;
            const angle = (i / 13) * 2 * Math.PI - Math.PI / 2;
            
            this.ctx.font = 'bold 24px Arial';
            this.ctx.fillStyle = '#333';
            const x1 = this.centerX + Math.cos(angle) * (this.radius - 40);
            const y1 = this.centerY + Math.sin(angle) * (this.radius - 40);
            this.ctx.fillText(num.toString(), x1, y1);
            
            this.ctx.font = 'bold 14px Arial';
            this.ctx.fillStyle = '#999';
            const x2 = this.centerX + Math.cos(angle) * (this.radius - 65);
            const y2 = this.centerY + Math.sin(angle) * (this.radius - 65);
            this.ctx.fillText(num2.toString(), x2, y2);
        }
    }
    
    drawTicks() {
        for (let i = 0; i < 52; i++) {
            const angle = (i / 52) * 2 * Math.PI - Math.PI / 2;
            const isMajor = i % 4 === 0;
            
            const startRadius = isMajor ? this.radius - 20 : this.radius - 10;
            const endRadius = this.radius - 5;
            
            const x1 = this.centerX + Math.cos(angle) * startRadius;
            const y1 = this.centerY + Math.sin(angle) * startRadius;
            const x2 = this.centerX + Math.cos(angle) * endRadius;
            const y2 = this.centerY + Math.sin(angle) * endRadius;
            
            this.ctx.beginPath();
            this.ctx.moveTo(x1, y1);
            this.ctx.lineTo(x2, y2);
            this.ctx.strokeStyle = isMajor ? '#666' : '#ccc';
            this.ctx.lineWidth = isMajor ? 3 : 1;
            this.ctx.stroke();
        }
    }
    
    drawHands(time26) {
        const totalSeconds = time26.totalSeconds;
        
        const secondsIn13Hours = 13 * 3600;
        const secondsIn1Hour = 3600;
        const secondsIn1Minute = 60;
        
        const hourAngle = ((totalSeconds % secondsIn13Hours) / secondsIn13Hours) * 2 * Math.PI - Math.PI / 2;
        this.drawHand(hourAngle, this.radius - 120, 8, '#2c3e50');
        
        const minuteAngle = ((totalSeconds % secondsIn1Hour) / secondsIn1Hour) * 2 * Math.PI - Math.PI / 2;
        this.drawHand(minuteAngle, this.radius - 80, 6, '#3498db');
        
        const secondAngle = ((totalSeconds % secondsIn1Minute) / secondsIn1Minute) * 2 * Math.PI - Math.PI / 2;
        this.drawHand(secondAngle, this.radius - 50, 2, '#e74c3c', true);
    }
    
    drawHand(angle, length, width, color, isSecondHand = false) {
        this.ctx.beginPath();
        this.ctx.moveTo(this.centerX, this.centerY);
        
        const endX = this.centerX + Math.cos(angle) * length;
        const endY = this.centerY + Math.sin(angle) * length;
        
        this.ctx.lineTo(endX, endY);
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = width;
        this.ctx.lineCap = 'round';
        this.ctx.stroke();
        
        if (isSecondHand) {
            this.ctx.beginPath();
            const backLength = 30;
            const backX = this.centerX - Math.cos(angle) * backLength;
            const backY = this.centerY - Math.sin(angle) * backLength;
            this.ctx.moveTo(this.centerX, this.centerY);
            this.ctx.lineTo(backX, backY);
            this.ctx.stroke();
        }
    }
    
    drawCenterDot() {
        this.ctx.beginPath();
        this.ctx.arc(this.centerX, this.centerY, 10, 0, 2 * Math.PI);
        this.ctx.fillStyle = '#333';
        this.ctx.fill();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new Clock26();
});
