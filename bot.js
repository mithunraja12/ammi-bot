const { Client, LocalAuth, Location } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const axios = require('axios');
const http = require('http');

// --- CONFIGURATION ---
const KITCHEN_LAT = 9.181373; 
const KITCHEN_LON = 77.888103;
const DELIVERY_RATE_PER_KM = 12;
const MAX_DELIVERY_DISTANCE = 10; 
let ADMIN_ID = '917867916601@c.us'; 

let menu = {
    "1": { name: "Masala Dosa", price: 99, cat: "Breakfast" },
    "2": { name: "Idly [2 Pieces]", price: 39, cat: "Breakfast" },
    "3": { name: "Ghee Ven Pongal", price: 89, cat: "Breakfast" },
    "4": { name: "Onion Uthappam", price: 59, cat: "Breakfast" },
    "5": { name: "Podi Dosa", price: 69, cat: "Breakfast" },
    "6": { name: "Rava Dosa", price: 69, cat: "Breakfast" },
    "7": { name: "Egg Dosa", price: 68, cat: "Breakfast" },
    "8": { name: "Kal Dosa [2 Pieces]", price: 59, cat: "Breakfast" },
    "9": { name: "Plain Dosa", price: 49, cat: "Breakfast" },
    "10": { name: "Tomato Rice", price: 59, cat: "Lunch & Rice" },
    "11": { name: "Curd Rice", price: 59, cat: "Lunch & Rice" },
    "12": { name: "Sambar Rice", price: 59, cat: "Lunch & Rice" },
    "13": { name: "Nei Soru (Ghee Rice)", price: 129, cat: "Lunch & Rice" },
    "14": { name: "Lemon Sevai", price: 99, cat: "Lunch & Rice" },
    "15": { name: "Tomato Sevai", price: 99, cat: "Lunch & Rice" },
    "16": { name: "Empty Biryani", price: 99, cat: "Biryani Specials" },
    "17": { name: "Egg Biryani", price: 119, cat: "Biryani Specials" },
    "18": { name: "Chicken Biryani", price: 149, cat: "Biryani Specials" },
    "19": { name: "Chilli Biryani", price: 149, cat: "Biryani Specials" },
    "20": { name: "Egg Noodles", price: 149, cat: "Noodles & Chapathi" },
    "21": { name: "Chicken Noodles", price: 149, cat: "Noodles & Chapathi" },
    "22": { name: "Kothu Chapathi", price: 129, cat: "Noodles & Chapathi" },
    "23": { name: "Chicken Kothu Chapathi", price: 179, cat: "Noodles & Chapathi" },
    "24": { name: "Pepper Chicken", price: 129, cat: "Sides & Gravy" },
    "25": { name: "Chicken Gravy/Kulambu", price: 119, cat: "Sides & Gravy" }
};

const sessions = {};
let isBotOnline = true; 

const client = new Client({ 
    authStrategy: new LocalAuth(),
    puppeteer: { 
        headless: "new", 
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
        executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/usr/bin/google-chrome-stable'
    }
});

client.on('qr', qr => {
    const qrLink = 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=' + encodeURIComponent(qr);
    console.log('\n-------------------------------------------');
    console.log('🔗 CLICK THIS LINK TO SCAN QR:');
    console.log(qrLink);
    console.log('-------------------------------------------\n');
    qrcode.generate(qr, { small: true });
});

client.on('ready', () => console.log('✅ Ammi\'s Kitchen Bot is ONLINE!'));

client.on('message', async msg => {
    const user = msg.from;
    const input = msg.body.toLowerCase().trim();
    if (user.includes('@g.us')) return;

    if (input === 'adminlock') { 
        ADMIN_ID = user; 
        return msg.reply(`🔑 Admin Locked: Your phone is now the controller.`); 
    }

    if (user === ADMIN_ID) {
        if (input === 'stop') { isBotOnline = false; return msg.reply("🛑 Kitchen OFFLINE."); }
        if (input === 'start') { isBotOnline = true; return msg.reply("✅ Kitchen ONLINE."); }
    }

    if (!isBotOnline) {
        if (input === 'haya') return msg.reply("🥘 *Greetings from Ammi's Kitchen!* 🙏\n\nSorry, we are currently closed.");
        return; 
    }

    // --- HAYA: START FRESH ---
    if (input === 'haya') {
        sessions[user] = { cart: [], step: 'ordering', totalFood: 0, userLocation: null, deliveryCharge: 0 }; // Full Reset
        let menuMsg = "🥘 *Greetings from Ammi's Kitchen!* 🥘\n\n";
        let categories = ["Breakfast", "Lunch & Rice", "Biryani Specials", "Noodles & Chapathi", "Sides & Gravy"];
        categories.forEach(cat => {
            const itemsInCategory = Object.entries(menu).filter(([id, item]) => item.cat === cat);
            if (itemsInCategory.length > 0) {
                menuMsg += `*--- ${cat.toUpperCase()} ---*\n`;
                itemsInCategory.forEach(([id, item]) => { menuMsg += `${id}. ${item.name} - ₹${item.price}\n`; });
                menuMsg += "\n";
            }
        });
        menuMsg += "Type the *Number* of the item you want to order.";
        return msg.reply(menuMsg);
    }

    if (!sessions[user]) return; // Ignore if user hasn't sent haya

    // --- ORDERING ---
    if (sessions[user].step === 'ordering' && /^\d+(,\s*\d+)*$/.test(input)) {
        const ids = input.split(',').map(id => id.trim());
        ids.forEach(id => { 
            if (menu[id]) { 
                sessions[user].cart.push(menu[id]); 
                sessions[user].totalFood += menu[id].price; 
            } 
        });
        let cartSummary = `🛒 *Your Current Cart:*\n`;
        sessions[user].cart.forEach((item, index) => { cartSummary += `${index + 1}. ${item.name} - ₹${item.price}\n`; });
        cartSummary += `\n💰 *Total Value: ₹${sessions[user].totalFood}*\n\n🔹 Send more numbers to add items.\n🔹 Type *Checkout* to finish.`;
        return msg.reply(cartSummary);
    }

    if (input === 'checkout' && sessions[user].cart.length > 0) {
        sessions[user].step = 'delivery_choice';
        return msg.reply(`Order Type:\n1. Takeaway\n2. Home Delivery`);
    }

    // --- DELIVERY CHOICE ---
    if (sessions[user].step === 'delivery_choice') {
        if (input === '1') confirmOrder(msg, user, "Takeaway");
        else if (input === '2') {
            sessions[user].step = 'waiting_location';
            msg.reply("Send your *Location* 📍 to check delivery.");
        }
        return;
    }

    // --- LOCATION HANDLING ---
    if (sessions[user].step === 'waiting_location') {
        if (msg.type === 'location') {
            sessions[user].userLocation = msg.location;
            try {
                const url = `http://router.project-osrm.org/route/v1/driving/${KITCHEN_LON},${KITCHEN_LAT};${msg.location.longitude},${msg.location.latitude}?overview=false`;
                const response = await axios.get(url);
                const distanceInKm = response.data.routes[0].distance / 1000;
                
                if (distanceInKm > MAX_DELIVERY_DISTANCE) {
                    sessions[user].step = 'final_confirm'; // Change step so they can pick 1
                    return msg.reply(`📍 Too far for delivery. Please type *1* for Takeaway.`);
                }

                const deliveryCharge = Math.ceil(distanceInKm * DELIVERY_RATE_PER_KM);
                sessions[user].deliveryCharge = deliveryCharge;
                sessions[user].step = 'final_confirm';

                let summary = `🏁 *Final Confirmation*\n\n`;
                summary += `1. Takeaway: ₹${sessions[user].totalFood}\n`;
                summary += `2. Home Delivery: ₹${sessions[user].totalFood} + ₹${deliveryCharge} (Delivery) = ₹${sessions[user].totalFood + deliveryCharge}\n\n`;
                summary += `Type *1* or *2* to confirm.`;
                return msg.reply(summary);
            } catch (error) { 
                sessions[user].step = 'final_confirm';
                msg.reply("Error calculating distance. Type *1* for Takeaway."); 
            }
        } else if (input === '1') {
            confirmOrder(msg, user, "Takeaway");
        }
        return;
    }

    // --- FINAL SELECTION ---
    if (sessions[user].step === 'final_confirm') {
        if (input === '1') { 
            sessions[user].deliveryCharge = 0; 
            confirmOrder(msg, user, "Takeaway"); 
        } else if (input === '2' && sessions[user].deliveryCharge > 0) {
            confirmOrder(msg, user, "Home Delivery");
        }
    }
});

async function confirmOrder(msg, user, type) {
    const session = sessions[user];
    const orderId = Math.floor(1000 + Math.random() * 9000);
    const totalAmount = session.totalFood + (session.deliveryCharge || 0);
    const contact = await msg.getContact();

    let bill = `✅ *Order Confirmed!* #${orderId}\n\n`;
    session.cart.forEach(item => { bill += `- ${item.name}: ₹${item.price}\n`; });
    bill += `\n*Grand Total: ₹${totalAmount}*\n\n🙏 Thank you!`;
    await msg.reply(bill);
    
    if (type === "Takeaway") {
        await msg.reply(`🥘 *Greetings from Ammi's Kitchen!* 🙏\nVisit us here:`);
        await client.sendMessage(user, new Location(KITCHEN_LAT, KITCHEN_LON, "Ammi's Kitchen"));
    }

    let adminAlert = `🚨 *NEW ORDER* #${orderId}\n👤 *From:* ${contact.number}\n🚚 *Type:* ${type}\n\n*Items Ordered:*\n`;
    session.cart.forEach(item => { adminAlert += `- ${item.name}: ₹${item.price}\n`; });
    adminAlert += `\n💰 *Food Total:* ₹${session.totalFood}`;
    
    if (type === "Home Delivery") {
        adminAlert += `\n📦 *Delivery Charge:* ₹${session.deliveryCharge}\n🏁 *GRAND TOTAL:* ₹${totalAmount}`;
        await client.sendMessage(ADMIN_ID, adminAlert);
        await client.sendMessage(ADMIN_ID, new Location(session.userLocation.latitude, session.userLocation.longitude, "Customer Location"));
    } else {
        adminAlert += `\n🏁 *GRAND TOTAL:* ₹${totalAmount}`;
        await client.sendMessage(ADMIN_ID, adminAlert);
    }
    
    delete sessions[user];
}

const port = process.env.PORT || 3000;
http.createServer((req, res) => { res.writeHead(200); res.end('Live'); }).listen(port);
client.initialize();
