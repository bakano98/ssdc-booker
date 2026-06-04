# SSDC Booker

Automated booking script for **SSDC ONLY. This will only work for Class 3A**, as long as the booking logic from SSDC's side does not change.

This script is able to book multiple slots at once. However, it still requires manual interaction from the user to checkout the slots that have been gotten.

There are some things for the user to fill it out. See comments in the script.

Please do not ask, "can you help me to ....." -- the answer is, no. Unless the script is broken and you totally cannot use it at all (i.e., you can't even login **FOR SSDC ONLY**), then I may consider updating this script again. Provided you give me your credentials... :D

# How to Use

1. First, clone this repository.
2. Next, you need to install [`nodejs`](https://nodejs.org/en).
3. Then you need to install the libraries necessary to run `book.mjs` by running `npm install`.
4. . `node book.mjs`
5. Put in your **session availabilities** in numbers, separate by commas (e.g., `1,2,3,4`)
6. Enter your username, then password separated by a comma (e.g., `123456,passw0rd`)
7. Let it run and hope you get a slot. Good luck.

# Q & A

## 1. Is this safe to use? Will I get banned?

I don't know. I made this myself and I have not gotten banned. I am open sourcing it for anyone to use so that maybe SSDC will do something about the bots lmao. 

**As always, USE THIS AT YOUR OWN RISK.**

## 2. Will this work for Class 3 (Manual/3C) bookings?

No.   

Unless you modify the booking logic, which should be simple to do if you have the know-how

## 3. How does this work?

The script simulates a user session. 

As much as possible, I have reduced the amount of UI elements to interact with so that it'll hopefully be faster than the booking bots out there. Hence, you will see minimal UI interaction.

But rest assured that this _fully_ simulates a normal user session. At least, until SSDC gets better at detecting robotic behaviour *shrug*

##  4. How reliable is this script? Can I expect to get bookings from this?
    
Yes. Expect to get bookings from this script. Approximately 30% of my lessons were obtained through using this script. The remaining is a mixture of camper, walk-in/e-appointments.  

Obviously, if you are in a rush then you should do everything you can to get slots. But if you have a lot of time and not enough money, you can probably fully rely on this script to obtain bookings. It also depends on what your availabilities are.  

In general, this script (before I released it to public) should be getting about 2 ~ 3 slots per day if you can make it for _every single session_ 

Ultimately, **whether this script is able to get you booking slots depends on luck**. 

This is because we do not know when SSDC will release slots. If this script checks for a date T-1s before SSDC releases a practical lesson slot, it's obvious that we will miss it.