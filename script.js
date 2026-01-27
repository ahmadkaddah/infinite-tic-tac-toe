const firebaseConfig = {
    apiKey: "AIzaSyA5FalCEUf0UuzX1xr5o8oH2ew3IXbMjnk",
    authDomain: "xando-2dace.firebaseapp.com",
    databaseURL: "https://xando-2dace-default-rtdb.firebaseio.com",
    projectId: "xando-2dace",
    storageBucket: "xando-2dace.firebasestorage.app",
    messagingSenderId: "986585749406",
    appId: "1:986585749406:web:380f7ed5bcddf7d197288f",
    measurementId: "G-DE2BGCC7Z8"
};

const app = firebase.initializeApp(firebaseConfig);
const db = firebase.database();

class TicTacToe {
    constructor(viewController, mode = 'PVP', updateRemoteCallback = null, myRole = null) {
        this.board = Array(9).fill(null);
        this.currentPlayer = 'X';
        this.marks = {
            'X': [],
            'O': []
        };
        this.gameActive = true;
        this.mode = mode;
        this.viewController = viewController;
        this.updateRemoteCallback = updateRemoteCallback;
        this.myRole = myRole;

        this.winConditions = [
            [0, 1, 2], [3, 4, 5], [6, 7, 8],
            [0, 3, 6], [1, 4, 7], [2, 5, 8],
            [0, 4, 8], [2, 4, 6]
        ];
    }

    makeMove(index) {
        if (this.mode === 'ONLINE' && this.currentPlayer !== this.myRole) {
            this.viewController.showToast("It's not your turn!");
            return false;
        }

        if (!this.gameActive || this.board[index]) return false;

        let newBoard = [...this.board];
        let newMarks = JSON.parse(JSON.stringify(this.marks));
        let nextPlayer = this.currentPlayer === 'X' ? 'O' : 'X';
        let removedIndex = null;

        newBoard[index] = this.currentPlayer;
        newMarks[this.currentPlayer].push(index);

        if (newMarks[this.currentPlayer].length > 3) {
            removedIndex = newMarks[this.currentPlayer].shift();
            newBoard[removedIndex] = null;
        }

        if (this.mode === 'ONLINE') {
            const victory = this.checkWinCondition(newBoard, this.currentPlayer);
            this.updateRemoteCallback({
                board: newBoard,
                marks: newMarks,
                currentPlayer: nextPlayer,
                winner: victory ? this.currentPlayer : null,
                winningLine: victory ? this.getWinningLineFromBoard(newBoard, this.currentPlayer) : null
            });
            return true;
        }

        this.board = newBoard;
        this.marks = newMarks;

        this.triggerHaptic();
        this.playSound('move');

        this.viewController.updateCell(index, this.currentPlayer, 'add');
        if (removedIndex !== null) {
            this.viewController.updateCell(removedIndex, null, 'remove');
        }

        if (this.checkWin()) {
            this.gameActive = false;
            this.viewController.showWin(this.currentPlayer, this.getWinningLine());
            this.playSound('win');
            return true;
        }

        this.currentPlayer = nextPlayer;
        this.viewController.updateTurnIndicator(this.currentPlayer);
        this.highlightFading();
        if (this.mode === 'PVE' && this.currentPlayer === 'O' && this.gameActive) {
            setTimeout(() => this.aiMove(), 600);
        }

        return true;
    }

    syncState(data) {
        const oldBoard = this.board;
        this.board = data.board || Array(9).fill(null);
        this.marks = data.marks || { X: [], O: [] };
        this.currentPlayer = data.currentPlayer;

        for (let i = 0; i < 9; i++) {
            if (this.board[i] !== oldBoard[i]) {
                if (this.board[i]) {
                    this.viewController.updateCell(i, this.board[i], 'add');
                    this.triggerHaptic();
                    this.playSound('move');
                } else {
                    this.viewController.updateCell(i, null, 'remove');
                }
            }
        }

        this.viewController.updateTurnIndicator(this.currentPlayer);
        this.highlightFading();

        if (data.winner) {
            this.gameActive = false;
            this.viewController.showWin(data.winner, data.winningLine);
        } else {
            this.gameActive = true;
            this.viewController.hideGameOver();
            this.viewController.winningLine.style.opacity = '0';
        }
    }

    highlightFading() {
        this.viewController.clearFading();
        const currentMarks = this.marks[this.currentPlayer];
        if (currentMarks && currentMarks.length === 3) {
            this.viewController.setFading(currentMarks[0]);
        }
    }

    checkWinCondition(board, player) {
        return this.winConditions.some(combination => {
            return combination.every(index => board[index] === player);
        });
    }

    getWinningLineFromBoard(board, player) {
        return this.winConditions.find(combination => {
            return combination.every(index => board[index] === player);
        });
    }

    checkWin() {
        return this.checkWinCondition(this.board, this.currentPlayer);
    }

    getWinningLine() {
        return this.getWinningLineFromBoard(this.board, this.currentPlayer);
    }

    triggerHaptic() {
        if (navigator.vibrate) {
            navigator.vibrate(this.currentPlayer === 'X' ? 10 : 20);
        }
    }

    playSound(type) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;

        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.connect(gain);
        gain.connect(ctx.destination);

        if (type === 'move') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(this.currentPlayer === 'X' ? 600 : 400, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(100, ctx.currentTime + 0.1);
            gain.gain.setValueAtTime(0.1, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
            osc.start();
            osc.stop(ctx.currentTime + 0.1);
        } else if (type === 'win') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(300, ctx.currentTime);
            osc.frequency.linearRampToValueAtTime(600, ctx.currentTime + 0.2);
            gain.gain.setValueAtTime(0.2, ctx.currentTime);
            gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.5);
            osc.start();
            osc.stop(ctx.currentTime + 0.5);
        }
    }

    aiMove() {
        let bestMove = this.findBestMove();
        this.makeMove(bestMove);
    }

    findBestMove() {
        for (let i = 0; i < 9; i++) {
            if (!this.board[i]) {
                this.board[i] = 'O';
                if (this.checkWin()) {
                    this.board[i] = null;
                    return i;
                }
                this.board[i] = null;
            }
        }

        this.currentPlayer = 'X';
        for (let i = 0; i < 9; i++) {
            if (!this.board[i]) {
                this.board[i] = 'X';
                if (this.checkWin()) {
                    this.board[i] = null;
                    this.currentPlayer = 'O';
                    return i;
                }
                this.board[i] = null;
            }
        }
        this.currentPlayer = 'O';

        if (!this.board[4]) return 4;

        let available = [];
        for (let i = 0; i < 9; i++) {
            if (!this.board[i]) available.push(i);
        }
        return available[Math.floor(Math.random() * available.length)];
    }
}

class GameViewController {
    constructor() {
        this.appContent = document.getElementById('appContent');
        this.views = {
            menu: document.getElementById('menuView'),
            lobby: document.getElementById('onlineLobbyView'),
            game: document.getElementById('gameView')
        };
        this.cells = [];
        this.turnIndicator = document.getElementById('currentTurn');
        this.winningLine = document.getElementById('winningLine');
        this.scores = { X: 0, O: 0 };

        this.initTheme();
        this.loadScores();
    }

    switchView(viewName) {
        Object.values(this.views).forEach(el => el.classList.remove('active'));
        this.views[viewName].classList.add('active');
    }

    initBoard(clickHandler) {
        const boardEl = document.getElementById('board');
        boardEl.innerHTML = '';
        this.cells = [];

        for (let i = 0; i < 9; i++) {
            const cell = document.createElement('div');
            cell.classList.add('cell');
            cell.dataset.index = i;
            cell.addEventListener('click', () => clickHandler(i));
            boardEl.appendChild(cell);
            this.cells.push(cell);
        }
        this.winningLine.style.opacity = '0';
    }

    updateCell(index, player, action) {
        const cell = this.cells[index];
        if (!cell) return;
        if (action === 'add') {
            cell.textContent = player;
            cell.className = `cell ${player.toLowerCase()} pop-in`;
        } else if (action === 'remove') {
            cell.textContent = '';
            cell.className = 'cell';
        }
    }

    setFading(index) {
        if (this.cells[index]) this.cells[index].classList.add('fading');
    }

    clearFading() {
        this.cells.forEach(c => c.classList.remove('fading'));
    }

    updateTurnIndicator(player) {
        this.turnIndicator.textContent = player;
        this.turnIndicator.className = player === 'X' ? 'player-x' : 'player-o';
    }

    showWin(winner, lineIndices) {
        this.drawWinningLine(lineIndices);

        confetti({
            particleCount: 150,
            spread: 70,
            origin: { y: 0.6 },
            colors: winner === 'X' ? ['#06b6d4', '#ffffff'] : ['#f43f5e', '#ffffff']
        });

        this.scores[winner]++;
        this.saveScores();
        this.updateScoreUI();

        setTimeout(() => {
            this.showGameOver(winner);
        }, 1500);
    }

    showGameOver(winner) {
        const overlay = document.getElementById('gameOverOverlay');
        const text = document.getElementById('winnerText');
        text.textContent = `Player ${winner} Wins!`;
        text.className = winner === 'X' ? 'player-x' : 'player-o';
        overlay.classList.remove('hidden');
    }

    hideGameOver() {
        document.getElementById('gameOverOverlay').classList.add('hidden');
    }

    drawWinningLine(indices) {
        if (!indices) return;
        const index1 = indices[0];
        const index3 = indices[2];
        const cell1 = this.cells[index1];
        const cell3 = this.cells[index3];

        const rect1 = cell1.offsetLeft + cell1.offsetWidth / 2;
        const rect1Y = cell1.offsetTop + cell1.offsetHeight / 2;
        const rect3 = cell3.offsetLeft + cell3.offsetWidth / 2;
        const rect3Y = cell3.offsetTop + cell3.offsetHeight / 2;

        const distance = Math.sqrt(Math.pow(rect3 - rect1, 2) + Math.pow(rect3Y - rect1Y, 2));
        const angle = Math.atan2(rect3Y - rect1Y, rect3 - rect1) * 180 / Math.PI;

        this.winningLine.style.width = `${distance}px`;
        this.winningLine.style.transform = `translate(${rect1}px, ${rect1Y}px) rotate(${angle}deg)`;
        this.winningLine.style.opacity = '1';
    }

    showToast(msg) {
        const toast = document.getElementById('toast');
        toast.textContent = msg;
        toast.classList.remove('hidden');
        setTimeout(() => toast.classList.add('hidden'), 3000);
    }

    initTheme() {
        const savedTheme = localStorage.getItem('theme') || 'dark';
        document.body.dataset.theme = savedTheme;
        document.getElementById('themeToggle').addEventListener('click', () => {
            const current = document.body.dataset.theme;
            const next = current === 'dark' ? 'light' : 'dark';
            document.body.dataset.theme = next;
            localStorage.setItem('theme', next);
        });
    }

    loadScores() {
        const saved = JSON.parse(localStorage.getItem('infinite_ttt_scores')) || { X: 0, O: 0 };
        this.scores = saved;
        this.updateScoreUI();
    }

    saveScores() {
        localStorage.setItem('infinite_ttt_scores', JSON.stringify(this.scores));
    }

    updateScoreUI() {
        document.getElementById('scoreX').textContent = this.scores.X;
        document.getElementById('scoreO').textContent = this.scores.O;
    }
}

class GameApp {
    constructor() {
        this.view = new GameViewController();
        this.game = null;
        this.currentRoom = null;
        this.roomListener = null;
    }

    startLocalPvP() {
        this.cleanupOnline();
        this.view.switchView('game');
        this.game = new TicTacToe(this.view, 'PVP');
        this.view.initBoard((i) => this.game.makeMove(i));
    }

    startPvE() {
        this.cleanupOnline();
        this.view.switchView('game');
        this.game = new TicTacToe(this.view, 'PVE');
        this.view.initBoard((i) => this.game.makeMove(i));
    }

    showOnlineMenu() {
        this.view.switchView('lobby');
    }

    showMenu() {
        this.cleanupOnline();
        this.view.switchView('menu');
        window.history.pushState({}, document.title, window.location.pathname);
    }

    quitGame() {
        this.showMenu();
        this.game = null;
    }

    restartGame() {
        this.view.hideGameOver();
        if (this.game.mode === 'PVP') {
            this.startLocalPvP();
        } else if (this.game.mode === 'PVE') {
            this.startPvE();
        } else if (this.game.mode === 'ONLINE') {
            this.resetOnlineGame();
        }
    }

    resetOnlineGame() {
        if (!this.currentRoom) return;
        db.ref('games/' + this.currentRoom).update({
            board: Array(9).fill(null),
            marks: { X: [], O: [] },
            winner: null,
            winningLine: null,
            currentPlayer: 'X'
        });
        this.view.hideGameOver();
    }

    createRoom() {
        const roomCode = Math.floor(1000 + Math.random() * 9000).toString();
        const gameRef = db.ref('games/' + roomCode);

        const initialState = {
            board: Array(9).fill(null),
            currentPlayer: 'X',
            marks: { X: [], O: [] },
            status: 'waiting',
            players: { X: true }
        };

        gameRef.set(initialState)
            .then(() => {
                this.currentRoom = roomCode;

                const codeDisplay = document.getElementById('createdRoomCode');
                const link = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;

                codeDisplay.innerHTML = `
                    <div style="margin-bottom:8px; font-size: 1.2rem; letter-spacing: 2px;">CODE: <strong>${roomCode}</strong></div>
                    <div style="font-size: 0.9rem; opacity: 0.8;">Share this link:</div>
                    <div style="font-size: 0.8rem; user-select: all; background: rgba(255,255,255,0.1); padding: 4px; border-radius: 4px; margin-top:4px;">${link}</div>
                `;
                codeDisplay.classList.remove('hidden');

                gameRef.child('players/X').onDisconnect().remove();

                gameRef.child('players/O').on('value', (snapshot) => {
                    if (snapshot.exists()) {
                        this.startGameOnline(roomCode, 'X');
                    }
                });
            })
            .catch(err => this.view.showToast("Error creating room"));
    }

    joinRoom(roomCode) {
        const gameRef = db.ref('games/' + roomCode);
        gameRef.once('value').then((snapshot) => {
            if (snapshot.exists()) {
                const data = snapshot.val();
                if (data.status === 'waiting') {
                    gameRef.update({
                        'players/O': true,
                        'status': 'playing'
                    });

                    gameRef.child('players/O').onDisconnect().remove();

                    this.startGameOnline(roomCode, 'O');
                } else if (data.status === 'playing') {
                    this.view.showToast("Room is full.");
                } else {
                    this.view.showToast("Room is full or finished.");
                }
            } else {
                this.view.showToast("Room not found.");
            }
        });
    }

    startGameOnline(roomCode, myRole) {
        this.currentRoom = roomCode;
        this.view.switchView('game');
        this.view.showToast(`Game Started! You are Player ${myRole}`);

        const updateRemote = (gameState) => {
            db.ref('games/' + roomCode).update(gameState);
        };

        this.game = new TicTacToe(this.view, 'ONLINE', updateRemote, myRole);
        this.view.initBoard((i) => this.game.makeMove(i));

        const gameRef = db.ref('games/' + roomCode);
        this.roomListener = gameRef.on('value', (snapshot) => {
            const data = snapshot.val();
            if (data) {
                if (data.status === 'playing' && (!data.players.X || !data.players.O)) {
                    this.view.showToast("Opponent Disconnected!");
                    setTimeout(() => this.showMenu(), 3000);
                    return;
                }

                this.game.syncState(data);
                if (data.status === 'finished') {
                }
            } else {
                this.view.showToast("Room closed.");
                this.showMenu();
            }
        });
    }

    cleanupOnline() {
        if (this.currentRoom && this.roomListener) {
            db.ref('games/' + this.currentRoom).off('value', this.roomListener);
        }
        this.currentRoom = null;
        this.roomListener = null;
        document.getElementById('createdRoomCode').classList.add('hidden');
    }
}

const gameApp = new GameApp();

document.getElementById('btnCreateRoom').addEventListener('click', () => {
    gameApp.createRoom();
});

document.getElementById('btnJoinRoom').addEventListener('click', () => {
    const input = document.getElementById('roomCodeInput');
    const code = input.value.trim();
    if (code.length === 4) {
        gameApp.joinRoom(code);
    } else {
        gameApp.view.showToast('Enter a 4-digit code');
    }
});

window.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    const roomCode = params.get('room');
    if (roomCode) {
        gameApp.showOnlineMenu();
        document.getElementById('roomCodeInput').value = roomCode;
        gameApp.view.showToast(`Joining Room ${roomCode}...`);
        setTimeout(() => gameApp.joinRoom(roomCode), 1000);
    }
});
