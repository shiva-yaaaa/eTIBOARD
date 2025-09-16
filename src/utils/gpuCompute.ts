/**
 * GPU-Accelerated Data Processing Utility
 * Uses WebGL compute shaders for parallel processing of large datasets
 */

interface GPUComputeContext {
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  isSupported: boolean;
}

class GPUDataProcessor {
  private context: GPUComputeContext | null = null;
  private canvas: HTMLCanvasElement | null = null;

  constructor() {
    this.initializeGPU();
  }

  private initializeGPU(): boolean {
    try {
      // Create canvas for GPU processing (fallback for OffscreenCanvas)
      if (typeof OffscreenCanvas !== 'undefined') {
        this.canvas = new OffscreenCanvas(1, 1) as any as HTMLCanvasElement;
      } else {
        this.canvas = document.createElement('canvas');
        this.canvas.width = 1;
        this.canvas.height = 1;
      }
      const gl = this.canvas.getContext('webgl2', {
        powerPreference: 'high-performance',
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false
      }) as WebGL2RenderingContext;

      if (!gl) {
        console.warn('WebGL2 not supported, falling back to CPU processing');
        return false;
      }

      // Check for compute shader support (WebGL 2.0 with extensions)
      const transformFeedbackExt = gl.getExtension('EXT_transform_feedback');
      if (!transformFeedbackExt) {
        console.warn('Transform feedback not supported, using basic GPU acceleration');
      }

      // Create compute shader program for data processing
      const vertexShaderSource = `#version 300 es
        precision highp float;
        
        // Input data as vertex attributes
        in float a_value;
        in float a_provider_id;
        in float a_kpi_id;
        in float a_time_id;
        
        // Output to transform feedback
        out float v_processed_value;
        out float v_provider_id;
        out float v_kpi_id;
        out float v_time_id;
        
        void main() {
          // Parallel processing logic
          v_processed_value = a_value;
          v_provider_id = a_provider_id;
          v_kpi_id = a_kpi_id;
          v_time_id = a_time_id;
          
          // Set position (required for vertex shader)
          gl_Position = vec4(0.0, 0.0, 0.0, 1.0);
        }
      `;

      const fragmentShaderSource = `#version 300 es
        precision highp float;
        out vec4 fragColor;
        
        void main() {
          fragColor = vec4(1.0);
        }
      `;

      const vertexShader = this.createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
      const fragmentShader = this.createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);

      if (!vertexShader || !fragmentShader) {
        throw new Error('Failed to create shaders');
      }

      const program = gl.createProgram();
      if (!program) {
        throw new Error('Failed to create shader program');
      }

      gl.attachShader(program, vertexShader);
      gl.attachShader(program, fragmentShader);

      // Set up transform feedback
      gl.transformFeedbackVaryings(program, [
        'v_processed_value',
        'v_provider_id', 
        'v_kpi_id',
        'v_time_id'
      ], gl.SEPARATE_ATTRIBS);

      gl.linkProgram(program);

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const error = gl.getProgramInfoLog(program);
        console.error('Shader program linking failed:', error);
        return false;
      }

      this.context = {
        gl,
        program,
        isSupported: true
      };

      console.log('🚀 GPU acceleration initialized successfully');
      return true;

    } catch (error) {
      console.warn('GPU initialization failed:', error);
      return false;
    }
  }

  private createShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;

    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const error = gl.getShaderInfoLog(shader);
      console.error('Shader compilation failed:', error);
      gl.deleteShader(shader);
      return null;
    }

    return shader;
  }

  /**
   * Process large dataset using GPU acceleration
   */
  async processDataOnGPU(
    data: Float32Array[],
    batchSize: number = 10000
  ): Promise<Float32Array[]> {
    if (!this.context?.isSupported || !data.length) {
      throw new Error('GPU processing not available');
    }

    const { gl, program } = this.context;
    const results: Float32Array[] = [];

    // Process data in batches to manage GPU memory
    for (let i = 0; i < data.length; i += batchSize) {
      const batch = data.slice(i, i + batchSize);
      const batchResult = await this.processBatch(gl, program, batch);
      results.push(...batchResult);
    }

    return results;
  }

  private async processBatch(
    gl: WebGL2RenderingContext,
    program: WebGLProgram,
    batch: Float32Array[]
  ): Promise<Float32Array[]> {
    gl.useProgram(program);

    // Create vertex buffer objects for input data
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    // Set up input buffers
    const inputBuffers = batch.map(array => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, array, gl.STATIC_DRAW);
      return buffer;
    });

    // Set up vertex attributes
    const locations = [
      gl.getAttribLocation(program, 'a_value'),
      gl.getAttribLocation(program, 'a_provider_id'),
      gl.getAttribLocation(program, 'a_kpi_id'),
      gl.getAttribLocation(program, 'a_time_id')
    ];

    inputBuffers.forEach((buffer, index) => {
      if (locations[index] >= 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(locations[index]);
        gl.vertexAttribPointer(locations[index], 1, gl.FLOAT, false, 0, 0);
      }
    });

    // Set up transform feedback
    const outputBuffers = batch.map(() => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, buffer);
      gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, batch[0].byteLength, gl.DYNAMIC_READ);
      return buffer;
    });

    const transformFeedback = gl.createTransformFeedback();
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, transformFeedback);

    outputBuffers.forEach((buffer, index) => {
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, index, buffer);
    });

    // Execute GPU processing
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS, 0, batch[0].length);
    gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);

    // Read results back from GPU
    const results: Float32Array[] = [];
    for (let i = 0; i < outputBuffers.length; i++) {
      gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, outputBuffers[i]);
      const resultData = new Float32Array(batch[i].length);
      gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, resultData);
      results.push(resultData);
    }

    // Cleanup
    inputBuffers.forEach(buffer => gl.deleteBuffer(buffer));
    outputBuffers.forEach(buffer => gl.deleteBuffer(buffer));
    gl.deleteTransformFeedback(transformFeedback);
    gl.deleteVertexArray(vao);

    return results;
  }

  /**
   * Check if GPU acceleration is available
   */
  isGPUAvailable(): boolean {
    return this.context?.isSupported ?? false;
  }

  /**
   * Get GPU info for performance optimization
   */
  getGPUInfo(): any {
    if (!this.context) return null;

    const { gl } = this.context;
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    
    return {
      vendor: debugInfo ? gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) : 'Unknown',
      renderer: debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : 'Unknown',
      version: gl.getParameter(gl.VERSION),
      maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
      maxVertexAttribs: gl.getParameter(gl.MAX_VERTEX_ATTRIBS),
      maxUniformVectors: gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS)
    };
  }

  /**
   * Cleanup GPU resources
   */
  dispose(): void {
    if (this.context) {
      const { gl, program } = this.context;
      gl.deleteProgram(program);
      this.context = null;
    }
    if (this.canvas) {
      this.canvas = null;
    }
  }
}

// Export singleton instance
export const gpuProcessor = new GPUDataProcessor();