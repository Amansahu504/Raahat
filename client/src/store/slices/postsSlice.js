import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { toast } from "react-toastify";
import { postsAPI } from "../../services/api";

// Async thunks
export const fetchPosts = createAsyncThunk(
  "posts/fetchPosts",
  async ({ page = 1, limit = 10, published = true }, { rejectWithValue }) => {
    try {
      const response = await postsAPI.getPosts(page, limit, published);
      return response.data;
    } catch (error) {
      const message = error.response?.data?.message || "Failed to fetch posts";
      return rejectWithValue(message);
    }
  }
);

export const fetchPost = createAsyncThunk(
  "posts/fetchPost",
  async (id, { rejectWithValue }) => {
    try {
      const response = await postsAPI.getPost(id);
      return response.data;
    } catch (error) {
      const message = error.response?.data?.message || "Failed to fetch post";
      return rejectWithValue(message);
    }
  }
);

export const createPost = createAsyncThunk(
  "posts/createPost",
  async (postData, { rejectWithValue }) => {
    try {
      const response = await postsAPI.createPost(postData);
      toast.success("Post created successfully!");
      return response.data;
    } catch (error) {
      const message = error.response?.data?.message || "Failed to create post";
      toast.error(message);
      return rejectWithValue(message);
    }
  }
);

export const updatePost = createAsyncThunk(
  "posts/updatePost",
  async ({ id, postData }, { rejectWithValue }) => {
    try {
      const response = await postsAPI.updatePost(id, postData);
      toast.success("Post updated successfully!");
      return response.data;
    } catch (error) {
      const message = error.response?.data?.message || "Failed to update post";
      toast.error(message);
      return rejectWithValue(message);
    }
  }
);

export const deletePost = createAsyncThunk(
  "posts/deletePost",
  async (id, { rejectWithValue }) => {
    try {
      await postsAPI.deletePost(id);
      toast.success("Post deleted successfully!");
      return id;
    } catch (error) {
      const message = error.response?.data?.message || "Failed to delete post";
      toast.error(message);
      return rejectWithValue(message);
    }
  }
);

export const likePost = createAsyncThunk(
  "posts/likePost",
  async (id, { rejectWithValue }) => {
    try {
      const response = await postsAPI.likePost(id);
      return { id, liked: response.data.liked };
    } catch (error) {
      const message = error.response?.data?.message || "Failed to like post";
      return rejectWithValue(message);
    }
  }
);

const initialState = {
  posts: [],
  currentPost: null,
  isLoading: false,
  error: null,
  pagination: {
    page: 1,
    limit: 10,
    total: 0,
    pages: 0,
  },
};

const postsSlice = createSlice({
  name: "posts",
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    clearCurrentPost: (state) => {
      state.currentPost = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch posts
      .addCase(fetchPosts.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchPosts.fulfilled, (state, action) => {
        state.isLoading = false;
        state.posts = action.payload.posts;
        state.pagination = action.payload.pagination;
        state.error = null;
      })
      .addCase(fetchPosts.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      // Fetch single post
      .addCase(fetchPost.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchPost.fulfilled, (state, action) => {
        state.isLoading = false;
        state.currentPost = action.payload.post;
        state.error = null;
      })
      .addCase(fetchPost.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      // Create post
      .addCase(createPost.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(createPost.fulfilled, (state, action) => {
        state.isLoading = false;
        state.posts.unshift(action.payload.post);
        state.error = null;
      })
      .addCase(createPost.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      // Update post
      .addCase(updatePost.fulfilled, (state, action) => {
        const index = state.posts.findIndex(
          (post) => post.id === action.payload.post.id
        );
        if (index !== -1) {
          state.posts[index] = action.payload.post;
        }
        if (state.currentPost?.id === action.payload.post.id) {
          state.currentPost = action.payload.post;
        }
      })
      // Delete post
      .addCase(deletePost.fulfilled, (state, action) => {
        state.posts = state.posts.filter((post) => post.id !== action.payload);
        if (state.currentPost?.id === action.payload) {
          state.currentPost = null;
        }
      })
      // Like post
      .addCase(likePost.fulfilled, (state, action) => {
        const { id, liked } = action.payload;
        const post = state.posts.find((post) => post.id === id);
        if (post) {
          if (liked) {
            post._count.likes += 1;
          } else {
            post._count.likes -= 1;
          }
        }
        if (state.currentPost?.id === id) {
          if (liked) {
            state.currentPost._count.likes += 1;
          } else {
            state.currentPost._count.likes -= 1;
          }
        }
      });
  },
});

export const { clearError, clearCurrentPost } = postsSlice.actions;
export default postsSlice.reducer;
