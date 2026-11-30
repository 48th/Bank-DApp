const CONTRACT_ADDRESS = "0xab78794f860392aed72f031057a7d1a6999cd1f8";

const SEPOLIA_CHAIN_ID = "0xaa36a7";

const ABI = [
    "function deposit() payable",
    "function withdraw(uint256 amount)",
    "function checkBlance() view returns (uint256)",
    "event Deposit(address indexed owner, uint256 amount)",
    "event Withdraw(address indexed owner, uint256 amount)"
];

let provider;
let signer;
let contract;
let currentAccount;
let busy = false;

const connectBtn = document.getElementById("connectBtn");
const depositBtn = document.getElementById("depositBtn");
const withdrawBtn = document.getElementById("withdrawBtn");
const checkBtn = document.getElementById("checkBtn");

const statusElement = document.getElementById("status");
const txLink = document.getElementById("txLink");
const contractLink = document.getElementById("contractLink");

function showStatus(message, type = "") {
    statusElement.textContent = message;
    statusElement.className = type;
}

function setBusy(value) {
    busy = value;

    connectBtn.disabled = value;
    depositBtn.disabled = value || !contract;
    withdrawBtn.disabled = value || !contract;
    checkBtn.disabled = value || !contract;
}

function getErrorMessage(error) {
    if (error.code === 4001 ||
        error.code === "ACTION_REJECTED") {
        return "Transaction rejected by user.";
    }

    return error.reason ||
           error.shortMessage ||
           error.message ||
           "Something went wrong.";
}

function showTransaction(hash) {
    txLink.href =
        `https://sepolia.etherscan.io/tx/${hash}`;

    txLink.hidden = false;
}

function resetConnection() {
    provider = null;
    signer = null;
    contract = null;
    currentAccount = null;

    document.getElementById("walletAddress")
        .textContent = "Not connected";

    document.getElementById("balance")
        .textContent = "0.0000";

    connectBtn.textContent = "Connect MetaMask";

    setBusy(false);
}

// ==========================================
// Connect MetaMask
// ==========================================

async function connectWallet() {
    if (busy) return;

    if (!window.ethereum) {
        showStatus("Please install MetaMask first.", "error");
        return;
    }

    if (!ethers.isAddress(CONTRACT_ADDRESS)) {
        showStatus("Please configure Contract Address.", "error");
        return;
    }

    try {
        setBusy(true);
        showStatus("Connecting wallet...", "pending");

        await window.ethereum.request({
            method: "eth_requestAccounts"
        });

        const chainId = await window.ethereum.request({
            method: "eth_chainId"
        });

        if (chainId !== SEPOLIA_CHAIN_ID) {
            await window.ethereum.request({
                method: "wallet_switchEthereumChain",
                params: [
                    { chainId: SEPOLIA_CHAIN_ID }
                ]
            });
        }

        provider = new ethers.BrowserProvider(
            window.ethereum
        );

        signer = await provider.getSigner();
        currentAccount = await signer.getAddress();

        const code = await provider.getCode(
            CONTRACT_ADDRESS
        );

        if (code === "0x") {
            throw new Error(
                "Smart Contract not found on Sepolia."
            );
        }

        contract = new ethers.Contract(
            CONTRACT_ADDRESS,
            ABI,
            signer
        );

        document.getElementById("walletAddress")
            .textContent = currentAccount;

        connectBtn.textContent = "Connected";

        await updateBalance();

        showStatus(
            "Wallet and Smart Contract connected.",
            "success"
        );

    } catch (error) {
        resetConnection();
        showStatus(getErrorMessage(error), "error");

    } finally {
        setBusy(false);
    }
}

// ==========================================
// Check Balance
// ==========================================

async function updateBalance() {
    if (!contract) {
        throw new Error("Please connect MetaMask first.");
    }

    const balance = await contract.checkBlance();

    document.getElementById("balance")
        .textContent = ethers.formatEther(balance);

    return balance;
}

async function checkBalance() {
    if (busy || !contract) return;

    try {
        setBusy(true);

        await updateBalance();

        showStatus(
            "Bank balance updated successfully.",
            "success"
        );

    } catch (error) {
        showStatus(getErrorMessage(error), "error");

    } finally {
        setBusy(false);
    }
}

// ==========================================
// Validate Amount
// ==========================================

function readAmount(inputId) {
    const value = document.getElementById(inputId)
        .value.trim();

    if (!/^\d+(\.\d{1,18})?$/.test(value)) {
        throw new Error("Please enter a valid ETH amount.");
    }

    const amount = ethers.parseEther(value);

    if (amount <= 0n) {
        throw new Error("Amount must be greater than zero.");
    }

    return amount;
}

// ==========================================
// Deposit ETH
// ==========================================

async function depositETH() {
    if (busy || !contract) return;

    try {
        setBusy(true);
        txLink.hidden = true;

        const amount = readAmount("depositAmount");

        showStatus(
            "Please confirm deposit in MetaMask.",
            "pending"
        );

        const tx = await contract.deposit({
            value: amount
        });

        showTransaction(tx.hash);

        showStatus(
            "Waiting for blockchain confirmation...",
            "pending"
        );

        await tx.wait();

        document.getElementById("depositAmount")
            .value = "";

        await updateBalance();

        showStatus(
            "Deposit successful!",
            "success"
        );

    } catch (error) {
        showStatus(getErrorMessage(error), "error");

    } finally {
        setBusy(false);
    }
}

// ==========================================
// Withdraw ETH
// ==========================================

async function withdrawETH() {
    if (busy || !contract) return;

    try {
        setBusy(true);
        txLink.hidden = true;

        const amount = readAmount("withdrawAmount");

        const balance = await contract.checkBlance();

        if (amount > balance) {
            throw new Error("Insufficient bank balance.");
        }

        showStatus(
            "Please confirm withdrawal in MetaMask.",
            "pending"
        );

        const tx = await contract.withdraw(amount);

        showTransaction(tx.hash);

        showStatus(
            "Waiting for blockchain confirmation...",
            "pending"
        );

        await tx.wait();

        document.getElementById("withdrawAmount")
            .value = "";

        await updateBalance();

        showStatus(
            "Withdrawal successful!",
            "success"
        );

    } catch (error) {
        showStatus(getErrorMessage(error), "error");

    } finally {
        setBusy(false);
    }
}

// ==========================================
// Button Events
// ==========================================

connectBtn.addEventListener("click", connectWallet);
checkBtn.addEventListener("click", checkBalance);
depositBtn.addEventListener("click", depositETH);
withdrawBtn.addEventListener("click", withdrawETH);

// ==========================================
// MetaMask Account / Network Changes
// ==========================================

if (window.ethereum) {
    window.ethereum.on("accountsChanged", () => {
        window.location.reload();
    });

    window.ethereum.on("chainChanged", () => {
        window.location.reload();
    });
}

// ==========================================
// Initialize
// ==========================================

if (ethers.isAddress(CONTRACT_ADDRESS)) {
    contractLink.textContent = CONTRACT_ADDRESS;

    contractLink.href =
        `https://sepolia.etherscan.io/address/${CONTRACT_ADDRESS}`;
}

resetConnection();