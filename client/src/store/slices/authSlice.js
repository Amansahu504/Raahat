import { createSlice, createAsyncThunk } from '@reduxjs/toolkit'
import { loginApi, registerApi } from '../../services/api'

const initialState = {
  token: null,
  user: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,
}

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials(state, action) {
      state.token = action.payload.token
      state.user = action.payload.user
      state.isAuthenticated = Boolean(action.payload.token)
    },
    logout(state) {
      state.token = null
      state.user = null
      state.isAuthenticated = false
      localStorage.removeItem('raahat_token')
      localStorage.removeItem('raahat_user')
    },
    clearError(state) {
      state.error = null
    }
  },
  extraReducers: builder => {
    builder
      .addCase(loginUser.pending, state => {
        state.isLoading = true
        state.error = null
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.isLoading = false
        state.token = action.payload.token
        state.user = action.payload.user
        state.isAuthenticated = true
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.isLoading = false
        state.error = action.payload || action.error.message
      })
      .addCase(registerUser.pending, state => {
        state.isLoading = true
        state.error = null
      })
      .addCase(registerUser.fulfilled, (state, action) => {
        state.isLoading = false
        state.token = action.payload.token
        state.user = action.payload.user
        state.isAuthenticated = true
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.isLoading = false
        state.error = action.payload || action.error.message
      })
  }
})

export const loginUser = createAsyncThunk('auth/login', async (credentials, { rejectWithValue }) => {
  try {
    const data = await loginApi(credentials)
    localStorage.setItem('raahat_token', data.token)
    localStorage.setItem('raahat_user', JSON.stringify(data.user))
    return data
  } catch (err) {
    return rejectWithValue(err.message)
  }
})

export const registerUser = createAsyncThunk('auth/register', async (payload, { rejectWithValue }) => {
  try {
    const data = await registerApi(payload)
    localStorage.setItem('raahat_token', data.token)
    localStorage.setItem('raahat_user', JSON.stringify(data.user))
    return data
  } catch (err) {
    return rejectWithValue(err.message)
  }
})

export const { setCredentials, logout, clearError } = authSlice.actions
export default authSlice.reducer

