import express from "express"
import dotenv from "dotenv"
import mongoose from "mongoose"
dotenv.config()
const port = process.env.PORT || 5000
const mongodbUrl = process.env.MONGODB_URL
import http from "http"
import { Server } from "socket.io"
import User from "./models/user.model.js"

const connectDb = async () => {
    try {
        await mongoose.connect(mongodbUrl)
        console.log("db connected")
    } catch (error) {
        console.log("db error")
    }
}

const app = express()
app.use(express.json())
const server = http.createServer(app)
// initialzieding socketio
const io = new Server(server, {
    cors: {
        origin: process.env.NEXT_BASE_URL
    }
})

//this is for sending data in real time with the driver id and send data in realtime api/booking/create/route.ts and showing datain patner and pending request page
app.post("/emit", async (req, res) => {
    const { event, userId, data } = req.body
    try {
        const user = await User.findById(userId)
        if (user.socketId) {
            io.to(user.socketId).emit(event, data)
        }
        return res.json({ success: true })
    } catch (error) {
        return res.json({ success: false })
    }
})


// recieve evets to server using io
io.on("connection", (socket) => {
    // listening socket with on
    socket.on("identity", async (userId) => {
        console.log("🚀 ~ userId:", userId)
        //we are puting userId inside a socket to use futher in disconnect we are doing for 
        socket.userId = userId
        await User.findByIdAndUpdate(userId, {
            socketId: socket.id,
            isOnline: true
        })
    })

    socket.on("update-location", async ({ userId, latitude, longitude }) => {
        await User.findByIdAndUpdate(userId, {
            location: {
                type: "Point",
                coordinates: [longitude, latitude]
            }
        })
    })

    //joining every rider and user in one room and seding the driver location to the driver-location-update and send the real time location ot the user of the driver location
    socket.on("join-ride", (bookingId) => {
        console.log("join ride", bookingId)
        socket.join(`ride-${bookingId}`)
    })

    socket.on("driver-location-update", ({ bookingId, latitude, longitude }) => {
        io.to(`ride-${bookingId}`).emit("driver-location", {
            latitude,
            longitude
        })
    })

    socket.on("chat-message", (data) => {
        io.to(`ride-${data.bookingId}`).emit("chat-message", data)
    })

    socket.on("disconnect", async () => {
        if (!socket.userId) return;
        await User.findByIdAndUpdate(socket.userId, {
            socketId: null,
            isOnline: false
        })
    })
})


server.listen(port, () => {
    console.log("server started and db connected");
    connectDb()
})
