---
created: 2026-12-16
description: El renderizado 3D no es tan difícil como pensabas.
---
El objetivo de este proyecto es crear un renderizador de modelos 3D en C++ que funcione en la terminal sin dependencias externas, con el fin de entender los fundamentos del renderizado 3D y la "fórmula mágica" que proyecta los modelos 3D en nuestra pantalla.

Puedes encontrar el código fuente en [GitHub](https://github.com/vid4l-07/3D-Render).

![[demo.mp4]]

# Funcionamiento del renderizador

El proceso de renderizado se divide en varias etapas:
- Proyección: transformar las coordenadas 3D en coordenadas 2D.
- Transformación de coordenadas: adaptar las coordenadas proyectadas a las dimensiones de la terminal.
- Rasterización: determinar qué píxeles hay que dibujar para representar las aristas del modelo.
- Renderizado en la terminal: mostrar los píxeles utilizando caracteres Unicode.

Pero antes de implementar estas etapas, necesitamos una forma de dibujar píxeles individuales en la terminal.

# Configuración de la terminal

El primer paso es conseguir que la terminal funcione como una pantalla en la que podamos dibujar píxeles individuales en cualquier posición $(x,y)$.
## Preparar la terminal

Para ello he creado una clase `Terminal` que controla la terminal actual mediante secuencias ANSI.

El constructor de esta clase modifica la configuración de la terminal mediante termios y secuencias de escape ANSI:
- Desactiva el modo canónico (ICANON) para recibir las pulsaciones sin necesidad de pulsar Enter.
- Desactiva ECHO para evitar que se muestren los caracteres introducidos.
- Ignora la señal SIGINT generada al pulsar Ctrl+C.
- Oculta el cursor y activa una pantalla alternativa.

## Aumentar la resolución de la terminal

El principal problema de dibujar en la terminal es que su resolución está limitada por el número de filas y columnas de caracteres.

Para aumentar esta resolución utilizaré los caracteres Unicode Sextants, que permiten representar diferentes combinaciones de subceldas dentro de un mismo carácter.

Cada celda se divide en una cuadrícula de 2 columnas y 3 filas:
<table style="text-align: center;">   <tr><td>1</td><td>2</td></tr>   <tr><td>3</td><td>4</td></tr>   <tr><td>5</td><td>6</td></tr> </table>

De esta forma conseguimos multiplicar por 2 la resolución horizontal y por 3 la vertical, obteniendo 6 veces más píxeles.
```cpp
get_sizes(columns, rows);

height = rows * 3;
width = columns * 2;
```

El estado de cada celda puede representarse mediante una máscara de 6 bits, donde cada bit indica si la subcelda correspondiente está encendida o apagada.

Para encender varias subceldas simultáneamente basta con combinar sus máscaras mediante una operación OR.
```txt
000100 -> Celda 3
001000 -> Celda 4
000100 | 001000 = 001100 -> Celdas 3 y 4
```

Una vez obtenida la máscara, necesitamos determinar qué carácter Unicode representa esa combinación.

Los caracteres Sextant comienzan en `U+1FB00` y están ordenados según el valor de sus máscaras. Sin embargo, existen cuatro combinaciones que se representan mediante caracteres de otros bloques Unicode:
- Espacio: `U+0020` $= 000000 = 0_{10}$
- Columna izquierda: `U+258C` $= 010101 = 21_{10}$
- Columna derecha: `U+2590` $= 101010 = 42_{10}$
- Bloque entero: `U+2588` $= 111111 = 63_{10}$

Esto causa que el índice del patrón quede desplazado en la secuencia de caracteres Unicode. Por tanto, para obtener el código correspondiente a una máscara, hay que restar el número de caracteres omitidos anteriormente.
- $(0,21)$ Se resta 1 por el carácter omitido 0.
- $(21,42)$ Se resta 2 por los caracteres omitidos 0 y 21.
- $(42,63)$ Se resta 3 por los caracteres omitidos 0, 21 y 42.

La función `get_code()` se encarga de realizar esta conversión y devolver el carácter codificado en UTF-8.
```cpp
std::string Terminal::get_code(uint8_t word) {
    if (word == 0) {                    // Space 
        return to_utf8(0x0020);
    } else if (word == 21) {            // Left half block
        return to_utf8(0x258C);
    } else if (word == 42) {            // Right half block
        return to_utf8(0x2590);
    } else if (word == 63) {            // Full block
        return to_utf8(0x2588);
    } else {
        return to_utf8(0x1FB00 + word - 1 - (word > 21) - (word > 42));  
    }
}
```

## Renderización de píxeles

Una vez que podemos encender 6 subceldas independientes por cada celda de la terminal hay que implementar una función que reciba unas coordenadas $(x,y)$ con la resolución aumentada y determine que subcelda activar en cada celda de la terminal.

Las coordenadas de la celda de la terminal que corresponden a las coordenadas $(x,y)$ se obtienen mediante la división entera por el número de subceldas.
$$
c_x=\left\lfloor\frac{x}{2}\right\rfloor,\qquad
c_y=\left\lfloor\frac{y}{3}\right\rfloor
$$

El módulo representa la subcelda dentro de ella.
$$
s_x=(x\bmod 2) + 1,\qquad
s_y=y\bmod 3
$$
> A la posición x se le suma 1 para evitar la posición 0 que no existe.

Para determinar el índice de la subcelda $(1,2,3,4,5,6)$ se multiplica el número de columnas por la coordenada $y$ y se suma la coordenada $x$.
$$
i = 2s_y + s_x
$$

Una vez determinado el índice de la subcelda la máscara se obtiene desplazando 1 hacia la izquierda $i - 1$ posiciones.

### Buffer de píxeles

Al encender dos subceldas en una misma celda en dos actualizaciones diferentes la segunda sobrescribiría la primera. 

Para evitarlo utilizaremos un buffer llamado `cels_status_buffer` que almacena el estado de cada celda de la terminal.
```cpp
cels_status_buffer.resize(columns * rows, 0);
```

De esta forma, para encender un píxel basta con combinar su máscara con el contenido anterior de la celda mediante una operación OR.

La implementación completa queda de la siguiente forma:
```cpp
void Terminal::set_pixel(int x, int y){
    if (x < 0 || y < 0 || x >= width || y >= height) {
        return;
    }
    int real_x = x / 2;
    int real_y = y / 3;

    int subcell_x = (x % 2) + 1;
    int subcell_y = y % 3;

    int position = 2 * subcell_y + subcell_x;
    uint8_t word = 1 << (position - 1);

    size_t index = real_y * columns + real_x;
    cels_status_buffer[index] |= word;
}
```

### Renderizar el buffer

Como la función `set_pixel()` no imprime los caracteres, hay que implementar una función que recorra el buffer e imprima cada carácter en la celda correspondiente desde la esquina superior izquierda:
```cpp
void Terminal::render() {
    std::cout << "\033[H";        // Move the cursor to (0,0)
    for (size_t i = 0; i < cels_status_buffer.size(); i++) {
        std::cout << get_code(cels_status_buffer[i]);
    }
    std::cout << std::flush;
}
```

Y una función que reinicie el buffer antes de dibujar el siguiente frame, evitando que los píxeles de diferentes frames se superpongan.
```cpp
void Terminal::clear_buffer() {
    std::fill(cels_status_buffer.begin(), cels_status_buffer.end(), 0);
}
```

# Proyección en perspectiva

## La fórmula mágica

El objetivo de la proyección en perspectiva es transformar un punto del espacio tridimensional $(x,y,z)$ en un punto bidimensional $(x',y')$ sobre el plano de proyección.

Para ello supondremos que la pantalla se encuentra en el plano $z=1$ y la cámara (el espectador) está situada en el origen $(0,0,0)$. El eje X e Y se conservan como antes.

Para proyectar un punto que se encuentra situado en el espacio 3D trazaremos una recta entre el origen $(0,0,0)$ y el punto. Después, calcularemos las coordenadas del punto en el que la recta corta la pantalla.

El esquema es el siguiente.
![[diagram.png]]

> En la vista horizontal de la imagen se están dibujando los ejes Y y Z, pero seria equivalente hacerlo con los ejes X y Z.

Para averiguar las coordenadas del punto de corte utilizaremos el teorema de Tales:
$$
\frac{y'}{y}=\frac{z'}{z}
$$
Como la pantalla se encuentra en $z=1$, entonces $z'=1$. Por tanto:
$$
\frac{y'}{y}=\frac{1}{z}
$$
Despejando $y'$:
$$
y'=\frac{y}{z}
$$

Como esta representación es equivalente para el eje X, obtenemos la siguiente fórmula:
$$
x'=\frac{x}{z}
$$

## Implementación

Para implementar el renderizado crearé una estructura `Point` con los campos `x`,`y`,`z`.
```cpp
struct Point {
    float x, y, z;
};
```
A continuación, crearé una función que reciba un `Point`, proyecte sus coordenadas sobre la pantalla y dibuje el píxel correspondiente

Antes de realizar la proyección hay que tener en cuenta dos casos:
- Si `z` es igual a 0 el programa lanzará un error al dividir por 0. Esto tiene sentido ya que no se puede proyectar un punto que se encuentra en el plano de la cámara.
- Si `z` es negativo, el punto se encuentra detrás de la cámara y no debería renderizarse.

Este segundo caso es especialmente importante porque nuestra fórmula también permite proyectar estos puntos, pero al dividir las coordenadas X e Y entre un número negativo ambas cambian de signo, provocando que el punto aparezca reflejado respecto al origen de la pantalla.

Para evitar ambos casos, descartaremos los puntos cuya coordenada Z sea menor o igual que cero.
```cpp
void draw_3d(Terminal& term, const Point& p) {
    if (p.z <= 0) { return; }
    float x = p.x/p.z;
    float y = p.y/p.z;
    draw_2d(term, x, y);
}
```

Una vez proyectado el punto sobre el plano de la pantalla, necesitamos transformar sus coordenadas $(x,y)$ en coordenadas de la terminal. De esto se encarga la función `draw_2d()`.

# Transformar las coordenadas

Las coordenadas obtenidas mediante la proyección todavía no se corresponden con posiciones de la terminal.

El área visible del plano de proyección está comprendida entre $-1$ y $1$ en los ejes X e Y, con el origen en el centro de la pantalla.

Sin embargo, la terminal utiliza un sistema de coordenadas diferente: el origen se encuentra en la esquina superior izquierda y el eje Y crece hacia abajo.

Por tanto, necesitamos transformar las coordenadas de un sistema al otro.
## Deducción

Para el eje X, queremos transformar el intervalo $[-1,1]$ en el intervalo $[0,w-1]$, siendo $w$ la anchura de la terminal en píxeles.

Primero sumamos 1 a la coordenada para trasladarla al intervalo $[0,2]$ y dividimos entre 2 para obtener un valor comprendido entre 0 y 1.

Finalmente, multiplicamos por $w-1$ para adaptar la coordenada a las dimensiones de la terminal:

$$
x_{term}=\frac{(x+1)(w-1)}{2}
$$

Para el eje Y realizamos el mismo procedimiento, pero invirtiendo el sentido de las coordenadas, ya que en la terminal el eje Y crece hacia abajo:

$$
y_{term}=\frac{(1-y)(h-1)}{2}
$$

Donde $h$ es la altura de la terminal en píxeles.

Las equivalencias después de la normalización son:
- $(-1,1) \to (0,0)$
- $(1,1) \to (w-1,0)$
- $(1,-1) \to (w-1,h-1)$
- $(-1,-1) \to (0,h-1)$

## Implementación

La función `scale()` aplica estas transformaciones a las coordenadas proyectadas.
```cpp
void scale(const Terminal& term, float& x, float& y) {
    x = int((term.width-1) * (x + 1) /2);
    y = int((term.height-1) * (1 - y) /2);
}
```

Las coordenadas resultantes se transforman a `int` porque la terminal solo recibe coordenadas enteras que corresponden a cada celda.

De esta forma ya podemos crear una función que reciba dos coordenadas en los intervalos $[-1,1]$, las transforme y las dibuje en la terminal.
```cpp
void draw_2d(Terminal& term, float x, float y) {
    scale(term, x, y);
    term.set_pixel(x, y);
}
```

# Rasterización

Hasta ahora podemos proyectar puntos tridimensionales y dibujarlos en la terminal. Sin embargo, para representar la geometría de un modelo necesitamos unir estos puntos mediante líneas.

Unir dos puntos en la terminal no es tan fácil como trazar una línea, ya que como la terminal se compone de píxeles discretos, no siempre existe una sucesión de píxeles que coincida exactamente con la recta que queremos dibujar.

El algoritmo de Bresenham permite determinar qué píxeles debemos encender para aproximarnos a una recta utilizando únicamente operaciones con números enteros.

## Idea del algoritmo

Cada vez que avanzamos en el eje X tenemos dos opciones:
- Movimiento horizontal: $(x+1,y)$
- Movimiento diagonal: $(x+1,y+1)$

Para decidir el movimiento se utiliza una variable llamada error, que permite llevar la cuenta de cuánto nos hemos desviado de la recta ideal.

Cuando la desviación es suficientemente grande avanzamos también en el eje Y.

## Cálculo del error

Primero calculamos la distancia entre los extremos de la recta en ambos ejes:
$$
dx=x_1-x_0\\
dy=y_1-y_0
$$

La pendiente de la recta viene dada por:
$$
m=\frac{dy}{dx}
$$

Esto significa que por cada posición que avanzamos en X, deberíamos avanzar $dy/dx$ posiciones en Y.

Sin embargo, como solo podemos dibujar píxeles en coordenadas enteras, acumularemos este desplazamiento en la variable error.

Para evitar trabajar con decimales, acumularemos directamente $dy$ y compararemos el doble del error con $dx$.

El procedimiento es el siguiente:
- Inicializamos el error a cero.
- Dibujamos el píxel actual.
- Avanzamos una posición en X y sumamos dy al error.
- Si el doble del error alcanza o supera $dx$, avanzamos también una posición en Y y restamos $dx$ al error.
- Repetimos el proceso hasta llegar al punto final.

Esta es una versión simplificada del algoritmo, pero podemos extender la misma idea para dibujar líneas en cualquier dirección y con cualquier pendiente.
## Implementación

La función que implementa este algoritmo recibe dos `Point` y los escala para convertirlos en coordenadas correspondientes a celdas de la terminal.

Luego, se calculan las distancias absolutas entre ambos puntos en cada eje (`dx` y `dy`) y el sentido en el que hay que avanzar (`sx` y `sy`). De esta forma, podemos dibujar rectas independientemente de su pendiente y orientación.

Se inicializa la variable `error` como la diferencia de `dx` y `dy`.

En cada iteración:
- Se dibuja el píxel correspondiente a las coordenadas actuales.
- Se comprueba si hemos alcanzado el punto final.
- Se calcula el doble del error (`e2`) para realizar las comparaciones sin necesidad de utilizar divisiones.
- Si `e2` > `-dy`, se avanza en el eje X y se resta `dy` al error.
- Si `e2` < `dx`, se avanza en el eje Y y se suma `dx` al error.
```cpp
void connect(Terminal& term, const Point& p0, const Point& p1) { 
    float x0 = p0.x / p0.z;
    float y0 = p0.y / p0.z;
    float x1 = p1.x / p1.z;
    float y1 = p1.y / p1.z;
    scale(term, x0, y0);
    scale(term, x1, y1);

    int dx = std::abs(x1 - x0);
    int dy = std::abs(y1 - y0);

    int sx = (x0 < x1) ? 1 : -1;
    int sy = (y0 < y1) ? 1 : -1;

    int error = dx - dy;

    while (true) {
        term.set_pixel(x0,y0);
        if (x0 == x1 && y0 == y1)
            break;

        int e2 = 2 * error;

        if (e2 > -dy) {
            error -= dy;
            x0 += sx;
        }

        if (e2 < dx) {
            error += dx;
            y0 += sy;
        }
    }
}
```

# Rotación

Para rotar un punto en un plano, hay que multiplicar el vector de las coordenadas $(x,y,z)$ por la matriz de rotación correspondiente al plano.
## Matriz de rotación 2D

Para rotar un punto $(x,y)$ en el espacio 2D (el plano XY) vamos a expresar las coordenadas utilizando trigonometría:
$$
x = r\cos(\alpha)\newline
y = r\sin(\alpha)
$$
> Siendo $r$ la distancia desde el origen al punto y $\alpha$ el ángulo que forma el vector con el eje X

De esta forma para rotar el punto un ángulo $\theta$ sumamos ese ángulo a $\alpha$:
$$
x' = r\cos(\alpha + \theta)\newline
y' = r\sin(\alpha + \theta)
$$
Aplicando las identidades trigonométricas de la suma:
$$
\cos(a+b)=\cos(a)\cos(b)-\sin(a)\sin(b)\newline
\sin(a+b)=\sin(a)\cos(b)+\cos(a)\sin(b)
$$
Obtenemos:
$$
x' = r[\cos(\alpha)\cos(\theta) -\sin(\alpha)\sin(\theta)]\newline
y' = r[\sin(\alpha)\cos(\theta) +\cos(\alpha)\sin(\theta)]
$$

Recordando que $x=r\cos(\alpha)$ y $y=r\sin(\alpha)$, podemos sustituir para simplificar las expresiones:
$$
x'=x\cos(\theta)-y\sin(\theta)\newline
y'=x\sin(\theta)+y\cos(\theta)
$$
Aquí aparece la primera matriz de rotación:
$$
R(\theta)=
\begin{pmatrix}
\cos(\theta)&-\sin(\theta)\\
\sin(\theta)&\cos(\theta)
\end{pmatrix}
$$

## Rotación en 3D

La idea es que rotar alrededor de un eje es equivalente a realizar una rotación 2D en el plano perpendicular al eje, manteniendo constante la coordenada correspondiente al eje de rotación:
- Eje X: rotamos en el plano YZ.
- Eje Y: rotamos en el plano XZ.
- Eje Z: rotamos en el plano XY.

Por ejemplo, para rotar sobre el eje X aplicamos la rotación en 2D sustituyendo las coordenadas $x$ e $y$ por $y$ y $z$, mientras que mantenemos $x$ constante:
$$
\begin{aligned}
x' &= x\\
y' &= y\cos(\theta)-z\sin(\theta)\\
z' &= y\sin(\theta)+z\cos(\theta)
\end{aligned}
$$

Podemos expresar el resultado mediante una matriz:
$$
R_x(\theta)=
\begin{pmatrix}
1&0&0\\
0&\cos(\theta)&-\sin(\theta)\\
0&\sin(\theta)&\cos(\theta)
\end{pmatrix}
$$

>Es importante mantener el orden de los ejes al realizar las sustituciones, ya que intercambiarlos invierte el sentido de la rotación. Por ejemplo, rotar un ángulo $(\theta)$ en el plano XY equivale a rotar un ángulo $(-\theta)$ si intercambiamos los ejes y utilizamos el orden YX.

## Implementación

Para la implementación, creé tres funciones, una para cada eje de rotación. Cada una recibe un `Point` y modifica sus coordenadas para reflejar su nueva posición tras la rotación, haciendo que los cambios sean persistentes.

```cpp
void rotate_x(Point& p, float angle) {
    float c = cos(angle);
    float s = sin(angle);

    float newy = p.y * c - p.z * s;
    float newz = p.y * s + p.z * c;

    p.y = newy;
    p.z = newz;
}

void rotate_y(Point& p, float angle) {
    float c = cos(angle);
    float s = sin(angle);

    float newx = p.x * c + p.z * s;
    float newz = -p.x * s + p.z * c;

    p.x = newx;
    p.z = newz;
}

void rotate_z(Point& p, float angle) {
    float c = cos(angle);
    float s = sin(angle);

    float newx = p.x * c - p.y * s;
    float newy = p.x * s + p.y * c;

    p.x = newx;
    p.y = newy;
}
```

> Hay que tener en cuenta que las funciones `cos()` y `sin()` reciben los ángulos en radianes, no en grados.

> [!Important]
> Las matrices de rotación realizan los giros alrededor del origen. Por tanto, si queremos que un modelo rote sobre su propio centro, primero debemos trasladar sus puntos al origen, realizar la rotación y, finalmente, trasladarlos de nuevo a su posición original.

Únicamente crearé una función que traslade los modelos en el eje Z para poder rotar un modelo alejado en el eje Z.
```cpp
Point translate_z(const Point& p, float z) {
    return {p.x,p.y,p.z + z};
}
```

# Integración del renderizador

Hasta ahora hemos implementado todos los componentes necesarios para representar un modelo tridimensional en la terminal.

Para comprobar su funcionamiento utilizaremos uno de los modelos 3D más sencillos: un cubo.

## Representación del modelo

Como nuestro renderizador únicamente dibuja las aristas de los modelos (*wireframe rendering*), basta con almacenar las coordenadas de sus vértices y las conexiones entre ellos.

Un cubo está formado por 8 vértices y 12 aristas.

Podemos representar sus vértices mediante un vector de `Point`, utilizando coordenadas locales respecto al centro del modelo.

```cpp
std::vector<Point> model = {
    {  0.25,  0.25,  0.25},
    { -0.25,  0.25,  0.25},
    { -0.25, -0.25,  0.25},
    {  0.25, -0.25,  0.25},

    {  0.25,  0.25,  -0.25},
    { -0.25,  0.25,  -0.25},
    { -0.25, -0.25,  -0.25},
    {  0.25, -0.25,  -0.25},
};
```

Para representar las aristas utilizaremos vectores de índices que representan qué vértices están unidos entre sí.
```cpp
std::vector<std::vector<size_t>> faces = {
    {0,1,2,3},
    {4,5,6,7},
    {0,4},
    {1,5},
    {2,6},
    {3,7}
};
```

De esta forma evitamos almacenar varias veces las coordenadas de un mismo vértice.

## Bucle de renderizado

Para generar cada frame debemos realizar las siguientes operaciones:
1. Limpiar el buffer de píxeles.
2. Aplicar las rotaciones a los vértices del modelo.
3. Trasladar el modelo a su posición en el espacio.
4. Proyectar y dibujar cada una de sus aristas.
5. Mostrar el contenido del buffer en la terminal.

Como los vértices originales están definidos respecto al centro del cubo, podemos realizar las rotaciones antes de trasladarlos para conseguir que el modelo gire sobre sí mismo.

```cpp
Terminal term;

float angle = 0.1;

while (true) {
	if (term.read_char() == 'q') {
		break;
	}

	for (auto& p : model) {
		rotate_y(p, angle);
		draw_3d(term, translate_z(p, 1));
	}

	for (const auto& face : faces) {
		for (size_t i = 0; i < face.size(); ++i) {
			Point a = model[face[i]];
			Point b = model[face[(i+1) % face.size()]];
			connect(term, translate_z(a, 1), translate_z(b,1));
		}
	}

	term.render();
	term.clear_buffer();

	std::this_thread::sleep_for(
		std::chrono::milliseconds(100)
	);
}
```

En cada frame partimos de las coordenadas originales del modelo y aplicamos las transformaciones correspondientes al ángulo actual.

Esto evita acumular los errores de precisión que podrían aparecer al modificar repetidamente las coordenadas de los mismos vértices.

Resultado:
![[cube.mp4]]

