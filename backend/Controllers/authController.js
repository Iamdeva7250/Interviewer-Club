
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { uploadToCloudinary } = require('../utils/cloudinary');
const {
  sendOTPEmail,
  sendWelcomeEmail,
  sendRegistrationOTPEmail
} = require('../utils/emailService');
const crypto = require('crypto');

// Generate a 4-digit OTP for registration
const generateRegistrationOTP = () => {
  return Math.floor(1000 + Math.random() * 9000).toString();
};

// Generate a 6-digit OTP for password reset
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

// ============================================================
// REGISTER USER
// ============================================================
exports.registerUser = async (req, res) => {
  try {
    const { fullName, email, password, username } = req.body;

    // Validate required fields
    if (!fullName || !email || !password || !username) {
      return res.status(400).json({
        message:
          'Please provide all required fields: fullName, username, email, and password'
      });
    }

    // Normalize values
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsername = username.trim().toLowerCase();

    // Validate username format
    const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;

    if (!usernameRegex.test(username.trim())) {
      return res.status(400).json({
        message:
          'Username must be 3-20 characters and can only contain letters, numbers, and underscores'
      });
    }

    // Check existing user
    let existingUser;

    try {
      existingUser = await User.findOne({
        email: normalizedEmail
      }).maxTimeMS(5000);
    } catch (dbError) {
      console.error(
        '❌ Database error during registration check:',
        dbError.message
      );

      return res.status(503).json({
        message:
          'Service temporarily unavailable. Please try again.',
        error:
          process.env.NODE_ENV === 'production'
            ? undefined
            : dbError.message
      });
    }

    // Check duplicate username
    try {
      const usernameConflict = await User.findOne({
        username: normalizedUsername,
        isEmailVerified: true
      }).maxTimeMS(5000);

      if (
        usernameConflict &&
        (!existingUser ||
          usernameConflict._id.toString() !==
            existingUser._id.toString())
      ) {
        return res.status(400).json({
          message:
            'Username is already taken. Please choose another.'
        });
      }
    } catch (dbError) {
      console.error(
        '❌ Database error during username check:',
        dbError.message
      );

      return res.status(503).json({
        message:
          'Service temporarily unavailable. Please try again.',
        error:
          process.env.NODE_ENV === 'production'
            ? undefined
            : dbError.message
      });
    }

    // ============================================================
    // EXISTING BUT UNVERIFIED USER
    // ============================================================
    if (existingUser) {
      if (!existingUser.isEmailVerified) {
        const otp = generateRegistrationOTP();

        const otpExpires = new Date(
          Date.now() + 10 * 60 * 1000
        );

        // Upload profile image if provided
        let uploadedPhotoUrl = '';

        if (req.file) {
          try {
            const result = await uploadToCloudinary(
              req.file.buffer,
              {
                folder: 'user_profiles'
              }
            );

            uploadedPhotoUrl = result.secure_url;
          } catch (uploadError) {
            console.error(
              'Cloudinary upload error:',
              uploadError
            );

            return res.status(500).json({
              message:
                'Failed to upload profile image. Please try again with a different image.'
            });
          }
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(
          password,
          10
        );

        // Update temporary user data
        existingUser.tempUserData = {
          fullName,
          username: normalizedUsername,
          email: normalizedEmail,
          password: hashedPassword,
          photo: uploadedPhotoUrl,
          hasAcceptedTerms: true
        };

        existingUser.emailVerificationOTP = otp;
        existingUser.emailVerificationOTPExpires =
          otpExpires;

        await existingUser.save();

        // Send registration OTP
        const emailResult =
          await sendRegistrationOTPEmail(
            normalizedEmail,
            otp,
            fullName
          );

        console.log(
          '📧 Email Result (Existing User):',
          emailResult
        );

        if (!emailResult.success) {
          console.error(
            'Email sending failed:',
            emailResult
          );

          return res.status(500).json({
            message:
              'Failed to send verification email',
            error: emailResult.error
          });
        }

        console.log(
          `✅ Re-registration OTP sent for ${normalizedEmail}. OTP: ${otp}`
        );

        return res.status(200).json({
          message:
            'OTP sent to your email. Please verify to complete registration.',
          email: normalizedEmail,
          requiresVerification: true
        });
      }

      return res.status(400).json({
        message: 'Email already registered'
      });
    }

    // ============================================================
    // UPLOAD PROFILE IMAGE
    // ============================================================
    let uploadedPhotoUrl = '';

    if (req.file) {
      try {
        const result = await uploadToCloudinary(
          req.file.buffer,
          {
            folder: 'user_profiles'
          }
        );

        uploadedPhotoUrl = result.secure_url;
      } catch (uploadError) {
        console.error(
          'Cloudinary upload error:',
          uploadError
        );

        return res.status(500).json({
          message:
            'Failed to upload profile image. Please try again with a different image.'
        });
      }
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(
      password,
      10
    );

    // Generate registration OTP
    const otp = generateRegistrationOTP();

    const otpExpires = new Date(
      Date.now() + 10 * 60 * 1000
    );

    // Create temporary user
    const newUser = new User({
      fullName: '',
      email: normalizedEmail,
      password: '',
      photo: '',
      isEmailVerified: false,
      emailVerificationOTP: otp,
      emailVerificationOTPExpires: otpExpires,

      tempUserData: {
        fullName,
        username: normalizedUsername,
        email: normalizedEmail,
        password: hashedPassword,
        photo: uploadedPhotoUrl,
        hasAcceptedTerms: true
      }
    });

    await newUser.save();

    // Send registration OTP
    const emailResult =
      await sendRegistrationOTPEmail(
        normalizedEmail,
        otp,
        fullName
      );

    console.log(
      '📧 Email Result:',
      emailResult
    );

    if (!emailResult.success) {
      console.error(
        'Email sending failed:',
        emailResult
      );

      // Delete temporary user if email failed
      await User.deleteOne({
        _id: newUser._id
      });

      return res.status(500).json({
        message:
          'Failed to send verification email',
        error: emailResult.error
      });
    }

    console.log(
      `✅ Registration successful for ${normalizedEmail}. OTP: ${otp}`
    );

    return res.status(201).json({
      message:
        'Verification code sent to your email. Please verify to complete registration.',
      email: normalizedEmail,
      requiresVerification: true
    });
  } catch (err) {
    console.error(
      'Registration Error:',
      err
    );

    // Handle multer errors
    if (err.name === 'MulterError') {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          message:
            'Image file is too large. Maximum size is 5MB.'
        });
      }

      return res.status(400).json({
        message:
          'Image upload error: ' + err.message
      });
    }

    // Handle file type errors
    if (
      err.message &&
      err.message.includes('Only JPEG')
    ) {
      return res.status(400).json({
        message: err.message
      });
    }

    return res.status(500).json({
      message: 'Server error',
      error: err.message
    });
  }
};

// ============================================================
// VERIFY REGISTRATION OTP
// ============================================================
exports.verifyRegistrationOTP = async (req, res) => {
  try {
    const { email, otp } = req.body;

    const normalizedEmail = email
      ?.trim()
      .toLowerCase();

    // Find user with valid OTP
    const user = await User.findOne({
      email: normalizedEmail,
      emailVerificationOTP: otp,
      emailVerificationOTPExpires: {
        $gt: Date.now()
      }
    });

    if (!user) {
      return res.status(400).json({
        message:
          'Invalid or expired verification code'
      });
    }

    // Check temporary registration data
    if (!user.tempUserData) {
      return res.status(400).json({
        message:
          'Registration data not found. Please try registering again.'
      });
    }

    // Complete registration
    user.fullName =
      user.tempUserData.fullName;

    user.username =
      user.tempUserData.username;

    user.password =
      user.tempUserData.password;

    user.photo =
      user.tempUserData.photo;

    user.hasAcceptedTerms =
      user.tempUserData.hasAcceptedTerms ||
      true;

    user.termsAcceptedAt = new Date();

    user.isEmailVerified = true;

    // Clear verification data
    user.emailVerificationOTP =
      undefined;

    user.emailVerificationOTPExpires =
      undefined;

    user.tempUserData =
      undefined;

    await user.save();

    // Send welcome email asynchronously
    sendWelcomeEmail(
      normalizedEmail,
      user.fullName
    ).catch(error => {
      console.error(
        'Failed to send welcome email:',
        error
      );
    });

    return res.status(200).json({
      message:
        'Email verified successfully! Your account has been created.',
      verified: true
    });
  } catch (err) {
    console.error(
      'OTP verification error:',
      err
    );

    return res.status(500).json({
      message: 'Server error',
      error: err.message
    });
  }
};

// ============================================================
// RESEND REGISTRATION OTP
// ============================================================
exports.resendRegistrationOTP = async (
  req,
  res
) => {
  try {
    const { email } = req.body;

    const normalizedEmail = email
      ?.trim()
      .toLowerCase();

    const user = await User.findOne({
      email: normalizedEmail,
      isEmailVerified: false
    });

    if (!user) {
      return res.status(404).json({
        message:
          'User not found or already verified'
      });
    }

    if (!user.tempUserData) {
      return res.status(400).json({
        message:
          'Registration data not found. Please try registering again.'
      });
    }

    // Generate new OTP
    const otp = generateRegistrationOTP();

    const otpExpires = new Date(
      Date.now() + 10 * 60 * 1000
    );

    user.emailVerificationOTP = otp;
    user.emailVerificationOTPExpires =
      otpExpires;

    await user.save();

    // Send OTP
    const emailResult =
      await sendRegistrationOTPEmail(
        normalizedEmail,
        otp,
        user.tempUserData.fullName
      );

    if (!emailResult.success) {
      console.error(
        'Email sending failed:',
        emailResult
      );

      return res.status(500).json({
        message:
          'Failed to send verification email',
        error: emailResult.error
      });
    }

    console.log(
      `✅ Registration OTP resent to ${normalizedEmail}. OTP: ${otp}`
    );

    return res.status(200).json({
      message:
        'New verification code sent to your email',
      email: normalizedEmail
    });
  } catch (err) {
    console.error(
      'Resend OTP error:',
      err
    );

    return res.status(500).json({
      message: 'Server error',
      error: err.message
    });
  }
};

// ============================================================
// LOGIN USER
// ============================================================
exports.loginUser = async (req, res) => {
  const startTime = Date.now();

  const SERVER_ID =
    Math.floor(Math.random() * 10000);

  console.log(
    `[${SERVER_ID}] 🚀 Login request received for email: ${req.body.email}`
  );

  try {
    const { email, password } = req.body;

    // Validate input
    if (!email || !password) {
      return res.status(400).json({
        message:
          'Please provide both email and password'
      });
    }

    const normalizedEmail = email
      .trim()
      .toLowerCase();

    // ========================================================
    // FIND USER
    // ========================================================
    let user;

    try {
      user = await User.findOne({
        email: normalizedEmail
      }).maxTimeMS(5000);

      // IMPORTANT DEBUG
      console.log(
        '🔎 LOGIN USER DEBUG:',
        {
          id: user?._id?.toString(),
          email: user?.email,
          role: user?.role,
          fullName: user?.fullName
        }
      );
    } catch (dbError) {
      console.error(
        '❌ Database error during login (findOne):',
        dbError.message
      );

      return res.status(503).json({
        message:
          'Service temporarily unavailable. Please try again.',
        error:
          process.env.NODE_ENV === 'production'
            ? undefined
            : dbError.message
      });
    }

    // User not found
    if (!user) {
      console.log(
        `❌ Login failed: User not found for email ${normalizedEmail}`
      );

      return res.status(400).json({
        message:
          'Invalid email or password'
      });
    }

    // ========================================================
    // EMAIL VERIFICATION CHECK
    // ========================================================
    if (!user.isEmailVerified) {
      console.log(
        `❌ Login failed: Email not verified for ${normalizedEmail}`
      );

      return res.status(403).json({
        message:
          'Please verify your email before logging in',
        requiresVerification: true,
        email: user.email
      });
    }

    // ========================================================
    // BAN CHECK
    // ========================================================
    if (user.isBanned) {
      console.log(
        `❌ Login failed: User banned - ${normalizedEmail}`
      );

      return res.status(403).json({
        message:
          'your account blocked by admin',
        isBanned: true
      });
    }

    // ========================================================
    // DELETED ACCOUNT CHECK
    // ========================================================
    if (user.isDeleted) {
      console.log(
        `❌ Login failed: Account deleted - ${normalizedEmail}`
      );

      return res.status(403).json({
        message:
          'This account has been deleted. Please contact support if you believe this is an error.',
        isDeleted: true
      });
    }

    // ========================================================
    // PASSWORD CHECK
    // ========================================================
    let isMatch;

    try {
      isMatch = await bcrypt.compare(
        password,
        user.password
      );
    } catch (bcryptError) {
      console.error(
        '❌ Bcrypt error during login:',
        bcryptError.message
      );

      return res.status(500).json({
        message:
          'Authentication error. Please try again.',
        error:
          process.env.NODE_ENV === 'production'
            ? undefined
            : bcryptError.message
      });
    }

    if (!isMatch) {
      console.log(
        `❌ Login failed: Password mismatch for ${normalizedEmail}`
      );

      return res.status(400).json({
        message:
          'Invalid email or password'
      });
    }

    // ========================================================
    // GENERATE JWT
    // ========================================================
    let token;

    try {
      token = jwt.sign(
        {
          userId: user._id,
          email: user.email,
          name: user.fullName
        },
        process.env.JWT_SECRET,
        {
          expiresIn: '7d'
        }
      );
    } catch (jwtError) {
      console.error(
        '❌ JWT generation error:',
        jwtError.message
      );

      return res.status(500).json({
        message:
          'Token generation failed. Please try again.',
        error:
          process.env.NODE_ENV === 'production'
            ? undefined
            : jwtError.message
      });
    }

    // ========================================================
    // DEVICE INFORMATION
    // ========================================================
    const userAgent =
      req.headers['user-agent'] ||
      'Unknown';

    const ip =
      req.ip ||
      req.connection?.remoteAddress ||
      'Unknown';

    const getDeviceInfo = ua => {
      let browser =
        'Unknown Browser';

      let os = 'Unknown OS';

      if (ua.includes('Edg')) {
        browser = 'Edge';
      } else if (ua.includes('Chrome')) {
        browser = 'Chrome';
      } else if (ua.includes('Firefox')) {
        browser = 'Firefox';
      } else if (ua.includes('Safari')) {
        browser = 'Safari';
      }

      if (ua.includes('Windows')) {
        os = 'Windows';
      } else if (ua.includes('Mac')) {
        os = 'macOS';
      } else if (ua.includes('Linux')) {
        os = 'Linux';
      } else if (ua.includes('Android')) {
        os = 'Android';
      } else if (
        ua.includes('iPhone') ||
        ua.includes('iPad')
      ) {
        os = 'iOS';
      }

      return {
        browser,
        os
      };
    };

    const { browser, os } =
      getDeviceInfo(userAgent);

    // ========================================================
    // CREATE SESSION
    // ========================================================
    const newSession = {
      token,
      device: `${browser} on ${os}`,
      browser,
      os,
      ip,
      location:
        'Location unavailable',
      createdAt: new Date(),
      lastActive: new Date()
    };

    // ========================================================
    // SAVE SESSION
    // ========================================================
    try {
      if (!user.sessions) {
        user.sessions = [];
      }

      user.sessions.push(
        newSession
      );

      // Keep only latest 5 sessions
      if (user.sessions.length > 5) {
        user.sessions =
          user.sessions.slice(-5);
      }

      await user.save();
    } catch (saveError) {
      console.error(
        '❌ Database error during login (save session):',
        saveError.message
      );

      return res.status(500).json({
        message:
          'Unable to establish a login session. Please try again.'
      });
    }

    // ========================================================
    // LOGIN SUCCESS
    // ========================================================
    const duration =
      Date.now() - startTime;

    console.log(
      `✅ Login successful for ${normalizedEmail} in ${duration}ms`
    );

    console.log(
      `👤 Logged-in user role: ${user.role}`
    );

    console.log(
      `👉 Sending 200 response to client for ${normalizedEmail}`
    );

    return res.status(200).json({
      message: 'Login successful',

      user: {
        userId: user._id,
        id: user._id,
        fullName: user.fullName,
        email: user.email,

        // IMPORTANT:
        // This role comes directly from MongoDB.
        role: user.role,

        photo: user.photo,
        bio: user.bio,
        location: user.location,
        website: user.website,
        linkedin: user.linkedin,
        github: user.github,
        createdAt: user.createdAt,

        token
      },

      token
    });
  } catch (err) {
    const duration =
      Date.now() - startTime;

    console.error(
      `❌ Login error after ${duration}ms:`,
      err.message
    );

    console.error(
      'Stack trace:',
      err.stack
    );

    return res.status(500).json({
      message:
        'Server error during login. Please try again.',
      error:
        process.env.NODE_ENV === 'production'
          ? undefined
          : err.message
    });
  }
};

// ============================================================
// FORGOT PASSWORD
// ============================================================
exports.forgotPassword = async (
  req,
  res
) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        message:
          'Please provide your email address'
      });
    }

    const normalizedEmail = email
      .trim()
      .toLowerCase();

    // Find user
    let user;

    try {
      user = await User.findOne({
        email: normalizedEmail
      }).maxTimeMS(5000);
    } catch (dbError) {
      console.error(
        '❌ Database error during forgot password:',
        dbError.message
      );

      return res.status(503).json({
        message:
          'Service temporarily unavailable. Please try again.',
        error:
          process.env.NODE_ENV === 'production'
            ? undefined
            : dbError.message
      });
    }

    if (!user) {
      return res.status(404).json({
        message: 'User not found'
      });
    }

    // Generate OTP
    const otp = generateOTP();

    const otpExpires = new Date(
      Date.now() + 10 * 60 * 1000
    );

    // Save OTP
    user.otp = otp;
    user.otpExpires = otpExpires;

    await user.save();

    // Send OTP email
    const emailResult =
      await sendOTPEmail(
        normalizedEmail,
        otp
      );

    if (!emailResult.success) {
      console.error(
        'Email sending failed:',
        emailResult
      );

      // Clear OTP if email failed
      user.otp = undefined;
      user.otpExpires = undefined;

      await user.save();

      return res.status(500).json({
        message:
          'Failed to send OTP email',
        error: emailResult.error,
        details:
          emailResult.details ||
          'No additional details available'
      });
    }

    console.log(
      `✅ Password reset OTP sent to ${normalizedEmail}`
    );

    return res.status(200).json({
      message:
        'OTP sent to your email'
    });
  } catch (err) {
    console.error(
      'Forgot password error:',
      err
    );

    return res.status(500).json({
      message: 'Server error',
      error: err.message
    });
  }
};

// ============================================================
// VERIFY PASSWORD RESET OTP
// ============================================================
exports.verifyOTP = async (
  req,
  res
) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({
        message:
          'Email and OTP are required'
      });
    }

    const normalizedEmail = email
      .trim()
      .toLowerCase();

    // Find user by email and OTP
    const user = await User.findOne({
      email: normalizedEmail,
      otp,
      otpExpires: {
        $gt: Date.now()
      }
    });

    if (!user) {
      return res.status(400).json({
        message:
          'Invalid or expired OTP'
      });
    }

    // Generate reset token
    const resetToken =
      crypto.randomBytes(20).toString('hex');

    const resetExpires = new Date(
      Date.now() + 30 * 60 * 1000
    );

    // Save reset token
    user.resetPasswordToken =
      resetToken;

    user.resetPasswordExpires =
      resetExpires;

    await user.save();

    return res.status(200).json({
      message:
        'OTP verified successfully',
      resetToken
    });
  } catch (err) {
    console.error(
      'OTP verification error:',
      err
    );

    return res.status(500).json({
      message: 'Server error',
      error: err.message
    });
  }
};

// ============================================================
// RESET PASSWORD
// ============================================================
exports.resetPassword = async (
  req,
  res
) => {
  try {
    const {
      resetToken,
      newPassword
    } = req.body;

    if (!resetToken || !newPassword) {
      return res.status(400).json({
        message:
          'Reset token and new password are required'
      });
    }

    // Basic password validation
    if (newPassword.length < 6) {
      return res.status(400).json({
        message:
          'Password must be at least 6 characters long'
      });
    }

    // Find user by reset token
    const user = await User.findOne({
      resetPasswordToken:
        resetToken,

      resetPasswordExpires: {
        $gt: Date.now()
      }
    });

    if (!user) {
      return res.status(400).json({
        message:
          'Invalid or expired reset token'
      });
    }

    // Hash new password
    const hashedPassword =
      await bcrypt.hash(
        newPassword,
        10
      );

    // Update password
    user.password =
      hashedPassword;

    // Clear reset fields
    user.resetPasswordToken =
      undefined;

    user.resetPasswordExpires =
      undefined;

    user.otp = undefined;

    user.otpExpires =
      undefined;

    await user.save();

    return res.status(200).json({
      message:
        'Password reset successful'
    });
  } catch (err) {
    console.error(
      'Password reset error:',
      err
    );

    return res.status(500).json({
      message: 'Server error',
      error: err.message
    });
  }
};
