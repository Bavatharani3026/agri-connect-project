FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY ["SupplierService.csproj", "./"]
RUN dotnet restore "SupplierService.csproj"
COPY . .
RUN dotnet publish "SupplierService.csproj" --configuration Release --no-restore --output /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_ENVIRONMENT=Production
ENV Kestrel__Endpoints__Http__Url=http://0.0.0.0:5004
EXPOSE 5004
ENTRYPOINT ["dotnet", "SupplierService.dll"]
